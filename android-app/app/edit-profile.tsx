import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { useProfile } from '../contexts/ProfileContext';
import { updateMyProfile } from '../lib/api';
import { MAX_RATE, MIN_RATE } from '../lib/reader/ReadingController';

// Cùng giới hạn với bộ đọc (ReadingController), để tốc độ đã lưu luôn đọc được đúng như chọn.
const MIN_SPEED = MIN_RATE;
const MAX_SPEED = MAX_RATE;
const STEP = 0.25;

const clampSpeed = (value: number) => Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(value * 100) / 100));

export default function EditProfileScreen() {
  const { session, loading: authLoading } = useAuth();
  const { profile, setProfile } = useProfile();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [speed, setSpeed] = useState(profile?.readingSpeed ?? 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) {
    return <SafeAreaView style={[styles.screen, styles.center]}><ActivityIndicator size="large" color="#175ba6" /></SafeAreaView>;
  }
  if (!session) return <Redirect href="/" />;
  if (!profile) return <Redirect href="/(tabs)/profile" />;

  const accessToken = session.access_token;

  async function save() {
    const trimmed = fullName.trim();
    if (!trimmed) {
      setError('Vui lòng nhập họ và tên.');
      return;
    }
    if (trimmed.length > 200) {
      setError('Họ tên không được vượt quá 200 ký tự.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await updateMyProfile(accessToken, { fullName: trimmed, readingSpeed: speed });
      setProfile(updated);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu hồ sơ. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={styles.heading}>Chỉnh sửa hồ sơ</Text>

          <View style={styles.card}>
            <Text style={styles.label}>Họ và tên</Text>
            <TextInput
              accessibilityLabel="Họ và tên"
              autoCapitalize="words"
              editable={!saving}
              maxLength={200}
              onChangeText={setFullName}
              style={styles.input}
              value={fullName}
            />

            <Text style={[styles.label, styles.speedLabel]}>Tốc độ đọc mặc định</Text>
            <View style={styles.speedRow}>
              <StepButton
                label="−"
                accessibilityLabel="Giảm tốc độ đọc"
                disabled={saving || speed <= MIN_SPEED}
                onPress={() => setSpeed((s) => clampSpeed(s - STEP))}
              />
              <Text
                accessibilityLabel={`Tốc độ đọc ${speed.toFixed(2)} lần`}
                accessibilityLiveRegion="polite"
                style={styles.speedValue}
              >
                {speed.toFixed(2)}x
              </Text>
              <StepButton
                label="+"
                accessibilityLabel="Tăng tốc độ đọc"
                disabled={saving || speed >= MAX_SPEED}
                onPress={() => setSpeed((s) => clampSpeed(s + STEP))}
              />
            </View>
            <Text style={styles.hint}>Từ 0.50x (chậm) đến 2.50x (nhanh), mỗi lần chỉnh 0.25x.</Text>
          </View>

          {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}

          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={save}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryPressed, saving && styles.disabled]}
          >
            {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Lưu thay đổi</Text>}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => router.back()}
            style={({ pressed }) => [styles.outlineButton, pressed && styles.outlinePressed]}
          >
            <Text style={styles.outlineText}>Huỷ</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function StepButton({ label, accessibilityLabel, disabled, onPress }: {
  label: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.stepButton, pressed && styles.primaryPressed, disabled && styles.disabled]}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: 24, paddingBottom: 40 },
  heading: { color: '#17365d', fontSize: 27, fontWeight: '700', lineHeight: 36, marginBottom: 20 },
  card: { backgroundColor: '#ffffff', borderRadius: 14, elevation: 2, padding: 20 },
  label: { color: '#243746', fontSize: 17, fontWeight: '600' },
  input: { borderColor: '#687b8b', borderRadius: 10, borderWidth: 1.5, color: '#17232e', fontSize: 17, marginTop: 8, minHeight: 52, paddingHorizontal: 14 },
  speedLabel: { marginTop: 24 },
  speedRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  stepButton: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, height: 56, justifyContent: 'center', width: 72 },
  stepText: { color: '#ffffff', fontSize: 30, fontWeight: '700' },
  speedValue: { color: '#17365d', fontSize: 32, fontWeight: '700' },
  hint: { color: '#405565', fontSize: 15, lineHeight: 22, marginTop: 12 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 16, lineHeight: 22, marginTop: 16, padding: 12 },
  primaryButton: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', marginTop: 24, minHeight: 54 },
  primaryPressed: { backgroundColor: '#10467f' },
  primaryText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  outlineButton: { alignItems: 'center', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', marginTop: 16, minHeight: 54 },
  outlinePressed: { backgroundColor: '#e8f1fb' },
  outlineText: { color: '#17365d', fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
