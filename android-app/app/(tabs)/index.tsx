import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../../contexts/ProfileContext';
import { pickImage, pickPdf, takePhoto, type PickResult } from '../../lib/pickers';

type Action = 'camera' | 'pdf' | 'gallery';

export default function HomeScreen() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  const displayName = profile?.fullName || session?.user.user_metadata.full_name || 'bạn';

  async function choose(action: Action, picker: () => Promise<PickResult>) {
    setBusy(action);
    setError(null);
    try {
      const result = await picker();
      if (result.status === 'error') {
        setError(result.message);
      } else if (result.status === 'picked') {
        const { source } = result;
        router.push({
          pathname: '/source-preview',
          params: {
            uri: source.uri,
            name: source.name,
            mimeType: source.mimeType,
            size: source.size == null ? '' : String(source.size),
            sourceType: source.sourceType,
          },
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể mở nguồn đọc. Vui lòng thử lại.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>Xin chào, {displayName}</Text>
        <Text style={styles.subheading}>Chọn nguồn tài liệu bạn muốn nghe đọc.</Text>
        {profile && (
          <Text style={styles.speed}>Tốc độ đọc mặc định: {profile.readingSpeed.toFixed(2)}x</Text>
        )}

        <SourceButton
          label="Chụp ảnh"
          hint="Mở camera để chụp trang sách hoặc tài liệu"
          loading={busy === 'camera'}
          disabled={busy !== null}
          onPress={() => choose('camera', takePhoto)}
        />
        <SourceButton
          label="Chọn file PDF"
          hint="Chọn tệp PDF từ bộ nhớ điện thoại"
          loading={busy === 'pdf'}
          disabled={busy !== null}
          onPress={() => choose('pdf', pickPdf)}
        />
        <SourceButton
          label="Chọn ảnh từ thư viện"
          hint="Chọn ảnh đã chụp sẵn trong thư viện"
          secondary
          loading={busy === 'gallery'}
          disabled={busy !== null}
          onPress={() => choose('gallery', pickImage)}
        />

        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

function SourceButton({ label, hint, secondary, loading, disabled, onPress }: {
  label: string;
  hint: string;
  secondary?: boolean;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled, busy: loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary ? styles.buttonSecondary : styles.buttonPrimary,
        pressed && (secondary ? styles.secondaryPressed : styles.primaryPressed),
        disabled && !loading && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? '#17365d' : '#ffffff'} />
      ) : (
        <View>
          <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{label}</Text>
          <Text style={[styles.buttonHint, secondary && styles.buttonHintSecondary]}>{hint}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  content: { padding: 24, paddingBottom: 40 },
  heading: { color: '#17365d', fontSize: 27, fontWeight: '700', lineHeight: 36 },
  subheading: { color: '#17232e', fontSize: 18, lineHeight: 26, marginTop: 8 },
  speed: { color: '#405565', fontSize: 16, marginTop: 8, marginBottom: 20 },
  button: { borderRadius: 14, justifyContent: 'center', marginTop: 16, minHeight: 96, padding: 20 },
  buttonPrimary: { backgroundColor: '#175ba6' },
  primaryPressed: { backgroundColor: '#10467f' },
  buttonSecondary: { backgroundColor: '#ffffff', borderColor: '#175ba6', borderWidth: 2 },
  secondaryPressed: { backgroundColor: '#e8f1fb' },
  buttonText: { color: '#ffffff', fontSize: 22, fontWeight: '700' },
  buttonTextSecondary: { color: '#17365d' },
  buttonHint: { color: '#e8f1fb', fontSize: 16, marginTop: 4 },
  buttonHintSecondary: { color: '#405565' },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 16, lineHeight: 22, marginTop: 20, padding: 12 },
  disabled: { opacity: 0.6 },
});
