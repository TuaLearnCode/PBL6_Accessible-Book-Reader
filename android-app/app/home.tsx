import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { getAuthErrorMessage } from '../lib/auth-errors';
import { getMyProfile, isBackendConfigured, type Profile } from '../lib/api';
import { supabase } from '../lib/supabase';

export default function HomeScreen() {
  const { session, loading } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!session || !isBackendConfigured) return;
    let active = true;
    getMyProfile(session.access_token)
      .then((data) => active && setProfile(data))
      .catch((error: unknown) => {
        if (active) setProfileError(error instanceof Error ? error.message : 'Không thể tải hồ sơ');
      });
    return () => { active = false; };
  }, [session]);

  if (loading) {
    return <SafeAreaView style={[styles.screen, styles.center]}><ActivityIndicator size="large" color="#175ba6" /></SafeAreaView>;
  }
  if (!session) {
    return <Redirect href="/" />;
  }

  async function signOut() {
    setSigningOut(true);
    const { error } = await supabase.auth.signOut();
    setSigningOut(false);
    if (error) {
      setProfileError(getAuthErrorMessage(error));
      return;
    }
    router.replace('/');
  }

  const displayName = profile?.fullName || session.user.user_metadata.full_name || 'Người dùng';

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>Xin chào, {displayName}</Text>
        <Text style={styles.success}>Bạn đã đăng nhập thành công.</Text>
        <View style={styles.infoCard}>
          <Text style={styles.label}>Email</Text>
          <Text selectable style={styles.value}>{profile?.email || session.user.email}</Text>
          {profile && <Text style={styles.meta}>Vai trò: {profile.role} · Trạng thái: {profile.status}</Text>}
          {!isBackendConfigured && (
            <Text style={styles.note}>Chưa cấu hình EXPO_PUBLIC_API_URL nên ứng dụng chưa tải hồ sơ từ Spring Boot.</Text>
          )}
          {profileError && <Text accessibilityLiveRegion="assertive" style={styles.error}>{profileError}</Text>}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={signingOut}
          onPress={signOut}
          style={({ pressed }) => [styles.signOutButton, pressed && styles.signOutPressed, signingOut && styles.disabled]}
        >
          {signingOut ? <ActivityIndicator color="#17365d" /> : <Text style={styles.signOutText}>Đăng xuất</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, padding: 24, justifyContent: 'center' },
  heading: { color: '#17365d', fontSize: 27, fontWeight: '700', lineHeight: 36 },
  success: { color: '#285f38', fontSize: 18, marginTop: 10, marginBottom: 24 },
  infoCard: { backgroundColor: '#ffffff', borderRadius: 14, padding: 20, elevation: 2 },
  label: { color: '#405565', fontSize: 16, fontWeight: '600' },
  value: { color: '#17232e', fontSize: 18, marginTop: 6 },
  meta: { color: '#405565', fontSize: 15, marginTop: 12 },
  note: { color: '#654d12', backgroundColor: '#fff6d8', borderRadius: 8, fontSize: 15, lineHeight: 22, marginTop: 16, padding: 12 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 15, lineHeight: 22, marginTop: 16, padding: 12 },
  signOutButton: { alignItems: 'center', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', minHeight: 54, marginTop: 24 },
  signOutPressed: { backgroundColor: '#e8f1fb' },
  signOutText: { color: '#17365d', fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
