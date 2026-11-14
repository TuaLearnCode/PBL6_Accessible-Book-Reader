import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getResetPasswordUrl } from '../lib/auth-callback';
import { getAuthErrorMessage } from '../lib/auth-errors';
import { supabase, supabaseConfigurationError } from '../lib/supabase';

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function submit() {
    setInfo(null);
    setError(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Email không đúng định dạng.');
      return;
    }
    if (supabaseConfigurationError) {
      setError(supabaseConfigurationError);
      return;
    }

    setSubmitting(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: getResetPasswordUrl(),
      });
      if (resetError && resetError.code === 'over_email_send_rate_limit') {
        setError(getAuthErrorMessage(resetError));
        return;
      }
      // Thông báo trung tính, không tiết lộ email có tồn tại hay không.
      setInfo(`Nếu ${normalizedEmail} đã đăng ký, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu. Hãy mở liên kết trên chính điện thoại này.`);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      setError('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  const disabled = submitting || cooldown > 0;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Quên mật khẩu</Text>
        <Text style={styles.message}>Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.</Text>

        <View>
          <Text style={styles.label}>Email</Text>
          <TextInput
            accessibilityLabel="Email"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            onSubmitEditing={submit}
            placeholder="Nhập email"
            placeholderTextColor="#667786"
            style={styles.input}
            value={email}
          />
        </View>

        {info && <Text accessibilityLiveRegion="polite" style={styles.info}>{info}</Text>}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={submit}
          style={[styles.button, disabled && styles.disabled]}
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>
              {cooldown > 0 ? `Gửi lại (${cooldown}s)` : 'Gửi email đặt lại mật khẩu'}
            </Text>
          )}
        </Pressable>

        <Pressable accessibilityRole="link" onPress={() => router.replace('/')} style={styles.link}>
          <Text style={styles.linkText}>Quay lại đăng nhập</Text>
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
  label: { color: '#243746', fontSize: 17, fontWeight: '600', marginBottom: 8 },
  input: { borderColor: '#687b8b', borderRadius: 10, borderWidth: 1, color: '#17232e', fontSize: 17, minHeight: 52, paddingHorizontal: 14 },
  info: { backgroundColor: '#e8f4ea', borderRadius: 8, color: '#1b5e20', fontSize: 16, lineHeight: 23, padding: 12 },
  error: { backgroundColor: '#fdecec', borderRadius: 8, color: '#8b1a1a', fontSize: 16, lineHeight: 23, padding: 12 },
  button: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', minHeight: 54, paddingHorizontal: 18 },
  disabled: { opacity: 0.65 },
  buttonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  link: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  linkText: { color: '#175ba6', fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
});
