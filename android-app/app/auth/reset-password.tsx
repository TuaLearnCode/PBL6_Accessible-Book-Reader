import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { parseAuthCode } from '../../lib/auth-callback';
import { getAuthErrorMessage } from '../../lib/auth-errors';
import { PASSWORD_HINT, validateNewPassword } from '../../lib/password';
import { supabase } from '../../lib/supabase';

type Stage = 'verifying' | 'form' | 'done' | 'invalid';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ code?: string; error_code?: string }>();
  const [stage, setStage] = useState<Stage>('verifying');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    // Chỉ cho đổi mật khẩu khi Supabase xác nhận mã và trả về session khôi phục.
    async function verify() {
      if (params.error_code) {
        invalid(getAuthErrorMessage({ code: params.error_code } as never));
        return;
      }
      const code = parseAuthCode(params.code);
      if (!code) {
        invalid('Liên kết đặt lại mật khẩu không hợp lệ. Hãy yêu cầu gửi lại email.');
        return;
      }
      try {
        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError || !data.session) {
          invalid(exchangeError ? getAuthErrorMessage(exchangeError) : 'Không thể xác nhận liên kết. Vui lòng thử lại.');
          return;
        }
        setStage('form');
      } catch {
        invalid('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
      }
    }

    function invalid(text: string) {
      setError(text);
      setStage('invalid');
    }

    void verify();
  }, [params.code, params.error_code]);

  async function submit() {
    setError(null);
    const passwordError = validateNewPassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirmation) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(getAuthErrorMessage(updateError));
        return;
      }
      // Đăng xuất các thiết bị khác để mật khẩu cũ không còn hiệu lực ở nơi khác.
      await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined);
      setStage('done');
    } catch {
      setError('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Đặt lại mật khẩu</Text>

        {stage === 'verifying' && (
          <>
            <ActivityIndicator size="large" color="#175ba6" />
            <Text accessibilityLiveRegion="polite" style={styles.message}>Đang xác minh liên kết...</Text>
          </>
        )}

        {stage === 'form' && (
          <>
            <Field
              label="Mật khẩu mới"
              value={password}
              onChangeText={setPassword}
              placeholder={PASSWORD_HINT}
              autoComplete="new-password"
            />
            <Field
              label="Xác nhận mật khẩu mới"
              value={confirmation}
              onChangeText={setConfirmation}
              placeholder="Nhập lại mật khẩu mới"
              autoComplete="new-password"
              onSubmitEditing={submit}
            />
            {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={submit}
              style={[styles.button, submitting && styles.disabled]}
            >
              {submitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Đổi mật khẩu</Text>}
            </Pressable>
          </>
        )}

        {stage === 'done' && (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.info}>Mật khẩu đã được đổi thành công.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)')} style={styles.button}>
              <Text style={styles.buttonText}>Tiếp tục</Text>
            </Pressable>
          </>
        )}

        {stage === 'invalid' && (
          <>
            {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
            <Pressable accessibilityRole="button" onPress={() => router.replace('/forgot-password')} style={styles.button}>
              <Text style={styles.buttonText}>Yêu cầu gửi lại email</Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor="#667786"
        secureTextEntry
        style={styles.input}
        {...props}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, elevation: 2, gap: 16 },
  title: { color: '#17365d', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  message: { color: '#243746', fontSize: 17, lineHeight: 25, textAlign: 'center' },
  label: { color: '#243746', fontSize: 17, fontWeight: '600', marginBottom: 8 },
  input: { borderColor: '#687b8b', borderRadius: 10, borderWidth: 1, color: '#17232e', fontSize: 17, minHeight: 52, paddingHorizontal: 14 },
  info: { backgroundColor: '#e8f4ea', borderRadius: 8, color: '#1b5e20', fontSize: 16, lineHeight: 23, padding: 12 },
  error: { backgroundColor: '#fdecec', borderRadius: 8, color: '#8b1a1a', fontSize: 16, lineHeight: 23, padding: 12 },
  button: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', minHeight: 54, paddingHorizontal: 18 },
  disabled: { opacity: 0.65 },
  buttonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
});
