import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AuthError } from '@supabase/supabase-js';
import { useAuth } from '../contexts/AuthContext';
import { getAuthCallbackUrl } from '../lib/auth-callback';
import { getAuthErrorMessage } from '../lib/auth-errors';
import { signInWithGoogle } from '../lib/google-auth';
import { PASSWORD_HINT, validateNewPassword } from '../lib/password';
import { supabase, supabaseConfigurationError } from '../lib/supabase';

type AuthMode = 'signIn' | 'signUp';

export function AuthScreen({ mode }: { mode: AuthMode }) {
  const { session, loading: sessionLoading } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isSignUp = mode === 'signUp';

  if (sessionLoading) {
    return <LoadingScreen />;
  }
  if (session) {
    return <Redirect href="/(tabs)" />;
  }

  async function submit() {
    setErrorMessage(null);
    const normalizedEmail = email.trim().toLowerCase();
    const validationError = validate(normalizedEmail);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    if (supabaseConfigurationError) {
      setErrorMessage(supabaseConfigurationError);
      return;
    }

    setSubmitting(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: getAuthCallbackUrl(),
          },
        });
        if (error) {
          setErrorMessage(getAuthErrorMessage(error));
          return;
        }
        // Khi bật chống dò email, Supabase trả user giả có identities rỗng cho email đã đăng ký.
        if (data.user && data.user.identities?.length === 0) {
          setErrorMessage(getAuthErrorMessage({ code: 'user_already_exists' } as AuthError));
          return;
        }
        if (!data.session) {
          router.replace({ pathname: '/verify-email', params: { email: normalizedEmail } });
        } else {
          router.replace('/(tabs)');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) {
          setErrorMessage(getAuthErrorMessage(error));
          if (error.code === 'email_not_confirmed') {
            router.push({ pathname: '/verify-email', params: { email: normalizedEmail } });
          }
          return;
        }
        router.replace('/(tabs)');
      }
    } catch {
      setErrorMessage('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  async function signInGoogle() {
    setErrorMessage(null);
    if (supabaseConfigurationError) {
      setErrorMessage(supabaseConfigurationError);
      return;
    }
    setSubmitting(true);
    try {
      const result = await signInWithGoogle();
      if (!result.ok) setErrorMessage(result.message);
    } catch {
      setErrorMessage('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  function validate(normalizedEmail: string): string | null {
    if (isSignUp && fullName.trim().length < 2) {
      return 'Họ và tên phải có ít nhất 2 ký tự.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return 'Email không đúng định dạng.';
    }
    if (!password) {
      return 'Vui lòng nhập mật khẩu.';
    }
    if (isSignUp) {
      const passwordError = validateNewPassword(password);
      if (passwordError) return passwordError;
    }
    if (isSignUp && password !== passwordConfirmation) {
      return 'Mật khẩu xác nhận không khớp.';
    }
    return null;
  }

  const actionLabel = isSignUp ? 'Đăng ký' : 'Đăng nhập';

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.title}>
              Ứng dụng hỗ trợ người khiếm thị đọc sách
            </Text>
            <Text accessibilityRole="header" style={styles.heading}>{actionLabel}</Text>

            {isSignUp && (
              <FormInput
                label="Họ và tên"
                value={fullName}
                onChangeText={setFullName}
                autoComplete="name"
                placeholder="Nhập họ và tên"
              />
            )}
            <FormInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="Nhập email"
            />
            <FormInput
              label="Mật khẩu"
              value={password}
              onChangeText={setPassword}
              autoCapitalize="none"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              placeholder={isSignUp ? PASSWORD_HINT : 'Nhập mật khẩu'}
              secureTextEntry
              onSubmitEditing={isSignUp ? undefined : submit}
            />
            {isSignUp && (
              <FormInput
                label="Xác nhận mật khẩu"
                value={passwordConfirmation}
                onChangeText={setPasswordConfirmation}
                autoCapitalize="none"
                autoComplete="new-password"
                placeholder="Nhập lại mật khẩu"
                secureTextEntry
                onSubmitEditing={submit}
              />
            )}

            {errorMessage && (
              <Text accessibilityLiveRegion="assertive" style={styles.error}>{errorMessage}</Text>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              disabled={submitting}
              onPress={submit}
              style={({ pressed }) => [
                styles.button,
                pressed && !submitting && styles.buttonPressed,
                submitting && styles.buttonDisabled,
              ]}
            >
              {submitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>{actionLabel}</Text>}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đăng nhập bằng Google"
              accessibilityHint="Mở trang xác thực của Google để đăng nhập hoặc tạo tài khoản"
              disabled={submitting}
              onPress={signInGoogle}
              style={({ pressed }) => [
                styles.googleButton,
                pressed && !submitting && styles.googlePressed,
                submitting && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.googleText}>Đăng nhập bằng Google</Text>
            </Pressable>

            {!isSignUp && (
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push('/forgot-password')}
                style={styles.linkButton}
              >
                <Text style={styles.linkText}>Quên mật khẩu?</Text>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace(isSignUp ? '/' : '/register')}
              style={styles.linkButton}
            >
              <Text style={styles.linkText}>
                {isSignUp ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FormInput({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#667786"
        style={styles.input}
        {...props}
      />
    </View>
  );
}

function LoadingScreen() {
  return (
    <SafeAreaView style={[styles.screen, styles.loading]}>
      <ActivityIndicator accessibilityLabel="Đang tải phiên đăng nhập" size="large" color="#175ba6" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  loading: { alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, elevation: 2 },
  title: { color: '#17365d', fontSize: 25, fontWeight: '700', lineHeight: 34, marginBottom: 28, textAlign: 'center' },
  heading: { color: '#1b2733', fontSize: 22, fontWeight: '600', marginBottom: 24 },
  label: { color: '#243746', fontSize: 17, fontWeight: '600', marginBottom: 8 },
  input: { borderColor: '#687b8b', borderRadius: 10, borderWidth: 1, color: '#17232e', fontSize: 17, minHeight: 52, paddingHorizontal: 14, marginBottom: 20 },
  error: { backgroundColor: '#fdecec', borderRadius: 8, color: '#8b1a1a', fontSize: 16, lineHeight: 23, marginBottom: 12, padding: 12 },
  button: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', minHeight: 54, marginTop: 8, paddingHorizontal: 18 },
  buttonPressed: { backgroundColor: '#10467f' },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  googleButton: { alignItems: 'center', backgroundColor: '#ffffff', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', minHeight: 54, marginTop: 12, paddingHorizontal: 18 },
  googlePressed: { backgroundColor: '#e8f1fb' },
  googleText: { color: '#17365d', fontSize: 18, fontWeight: '700' },
  linkButton: { alignItems: 'center', minHeight: 48, justifyContent: 'center', marginTop: 12 },
  linkText: { color: '#175ba6', fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
});
