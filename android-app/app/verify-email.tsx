import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { getAuthCallbackUrl } from '../lib/auth-callback';
import { getAuthErrorMessage } from '../lib/auth-errors';
import { supabase } from '../lib/supabase';

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyEmailScreen() {
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const email = (Array.isArray(emailParam) ? emailParam[0] : emailParam)?.trim().toLowerCase() ?? '';
  const { session } = useAuth();
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [sending, setSending] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (session) {
    return <Redirect href="/(tabs)" />;
  }

  async function resend() {
    if (!email || sending || cooldown > 0) return;
    setInfo(null);
    setError(null);
    setSending(true);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: getAuthCallbackUrl() },
      });
      if (resendError) {
        setError(getAuthErrorMessage(resendError));
      } else {
        setInfo('Đã gửi lại email xác nhận. Vui lòng kiểm tra hộp thư.');
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      setError('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Kiểm tra email của bạn</Text>
        <Text style={styles.message}>
          {email
            ? `Nếu ${email} hợp lệ, bạn sẽ nhận được email xác nhận. `
            : 'Bạn sẽ nhận được email xác nhận. '}
          Hãy mở email và nhấn vào liên kết trên chính điện thoại này để hoàn tất đăng ký.
        </Text>

        {info && <Text accessibilityLiveRegion="polite" style={styles.info}>{info}</Text>}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: sending || cooldown > 0 || !email }}
          disabled={sending || cooldown > 0 || !email}
          onPress={resend}
          style={[styles.button, (sending || cooldown > 0 || !email) && styles.disabled]}
        >
          {sending ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>
              {cooldown > 0 ? `Gửi lại email (${cooldown}s)` : 'Gửi lại email'}
            </Text>
          )}
        </Pressable>

        <Pressable accessibilityRole="link" onPress={() => router.replace('/')} style={styles.link}>
          <Text style={styles.linkText}>Tôi đã xác nhận, đăng nhập</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, elevation: 2, gap: 16 },
  title: { color: '#17365d', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  message: { color: '#243746', fontSize: 17, lineHeight: 25 },
  info: { backgroundColor: '#e8f4ea', borderRadius: 8, color: '#1b5e20', fontSize: 16, padding: 12 },
  error: { backgroundColor: '#fdecec', borderRadius: 8, color: '#8b1a1a', fontSize: 16, padding: 12 },
  button: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', minHeight: 54, paddingHorizontal: 18 },
  disabled: { opacity: 0.65 },
  buttonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  link: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  linkText: { color: '#175ba6', fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
});
