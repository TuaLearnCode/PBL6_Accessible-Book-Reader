import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { parseAuthCode } from '../../lib/auth-callback';
import { getAuthErrorMessage } from '../../lib/auth-errors';
import { supabase } from '../../lib/supabase';

type Status = 'verifying' | 'success' | 'error';

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; error_code?: string }>();
  const { session } = useAuth();
  const [status, setStatus] = useState<Status>('verifying');
  const [message, setMessage] = useState('Đang xác thực tài khoản, vui lòng chờ...');
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    // Chỉ coi là xác minh thành công khi Supabase trả về session; tham số URL một mình không đủ.
    async function verify() {
      if (params.error_code) {
        fail(getAuthErrorMessage({ code: params.error_code } as never));
        return;
      }
      const code = parseAuthCode(params.code);
      if (!code) {
        fail('Liên kết xác nhận không hợp lệ. Hãy yêu cầu gửi lại email xác nhận.');
        return;
      }
      try {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error || !data.session) {
          fail(error ? getAuthErrorMessage(error) : 'Không thể xác nhận email. Vui lòng thử lại.');
          return;
        }
        setStatus('success');
        setMessage('Xác thực thành công. Đang đăng nhập...');
        router.replace('/(tabs)');
      } catch {
        fail('Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.');
      }
    }

    function fail(text: string) {
      setStatus('error');
      setMessage(text);
    }

    void verify();
  }, [params.code, params.error_code]);

  useEffect(() => {
    if (session) router.replace('/(tabs)');
  }, [session]);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Xác thực tài khoản</Text>
        {status === 'verifying' && <ActivityIndicator size="large" color="#175ba6" />}
        <Text accessibilityLiveRegion="assertive" style={[styles.message, status === 'error' && styles.error]}>
          {message}
        </Text>
        {status === 'error' && (
          <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.button}>
            <Text style={styles.buttonText}>Về màn hình đăng nhập</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, elevation: 2, gap: 16 },
  title: { color: '#17365d', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  message: { color: '#243746', fontSize: 17, lineHeight: 25, textAlign: 'center' },
  error: { backgroundColor: '#fdecec', borderRadius: 8, color: '#8b1a1a', padding: 12 },
  button: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', minHeight: 54, paddingHorizontal: 18 },
  buttonText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
});
