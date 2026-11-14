import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../../contexts/ProfileContext';
import { isBackendConfigured } from '../../lib/api';
import { getAuthErrorMessage } from '../../lib/auth-errors';
import { supabase } from '../../lib/supabase';

export default function ProfileScreen() {
  const { session } = useAuth();
  const { profile, loading, error, refresh } = useProfile();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function signOut() {
    setSigningOut(true);
    setSignOutError(null);
    const { error: authError } = await supabase.auth.signOut();
    setSigningOut(false);
    if (authError) {
      setSignOutError(getAuthErrorMessage(authError));
      return;
    }
    router.replace('/');
  }

  const name = profile?.fullName || session?.user.user_metadata.full_name || 'Chưa đặt tên';
  const email = profile?.email || session?.user.email || '';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>Hồ sơ cá nhân</Text>

        <View style={styles.card}>
          <Field label="Họ và tên" value={name} />
          <Field label="Email" value={email} selectable />
          {profile && (
            <>
              <Field label="Tốc độ đọc mặc định" value={`${profile.readingSpeed.toFixed(2)}x`} />
              <Field label="Vai trò" value={profile.role === 'admin' ? 'Quản trị viên' : 'Người dùng'} />
              <Field label="Trạng thái" value={profile.status === 'active' ? 'Đang hoạt động' : 'Đã khoá'} />
            </>
          )}
          {loading && <ActivityIndicator accessibilityLabel="Đang tải hồ sơ" color="#175ba6" style={styles.loader} />}
          {!isBackendConfigured && (
            <Text style={styles.note}>Chưa cấu hình EXPO_PUBLIC_API_URL nên chưa tải được hồ sơ từ máy chủ.</Text>
          )}
          {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
          {error && (
            <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.retry}>
              <Text style={styles.retryText}>Thử tải lại</Text>
            </Pressable>
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chỉnh sửa hồ sơ và tốc độ đọc"
          disabled={!profile}
          onPress={() => router.push('/edit-profile')}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryPressed, !profile && styles.disabled]}
        >
          <Text style={styles.primaryText}>Chỉnh sửa hồ sơ</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={signingOut}
          onPress={signOut}
          style={({ pressed }) => [styles.outlineButton, pressed && styles.outlinePressed, signingOut && styles.disabled]}
        >
          {signingOut ? <ActivityIndicator color="#17365d" /> : <Text style={styles.outlineText}>Đăng xuất</Text>}
        </Pressable>
        {signOutError && <Text accessibilityLiveRegion="assertive" style={styles.error}>{signOutError}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value, selectable }: { label: string; value: string; selectable?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable={selectable} style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  content: { padding: 24, paddingBottom: 40 },
  heading: { color: '#17365d', fontSize: 27, fontWeight: '700', lineHeight: 36, marginBottom: 20 },
  card: { backgroundColor: '#ffffff', borderRadius: 14, elevation: 2, padding: 20 },
  field: { marginBottom: 16 },
  label: { color: '#405565', fontSize: 16, fontWeight: '600' },
  value: { color: '#17232e', fontSize: 19, marginTop: 4 },
  loader: { marginTop: 8 },
  note: { color: '#654d12', backgroundColor: '#fff6d8', borderRadius: 8, fontSize: 15, lineHeight: 22, padding: 12 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 15, lineHeight: 22, marginTop: 8, padding: 12 },
  retry: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  retryText: { color: '#175ba6', fontSize: 17, fontWeight: '700' },
  primaryButton: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', marginTop: 24, minHeight: 54 },
  primaryPressed: { backgroundColor: '#10467f' },
  primaryText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  outlineButton: { alignItems: 'center', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', marginTop: 16, minHeight: 54 },
  outlinePressed: { backgroundColor: '#e8f1fb' },
  outlineText: { color: '#17365d', fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
