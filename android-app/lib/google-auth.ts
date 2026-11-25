import * as Linking from 'expo-linking';
import { getAuthCallbackUrl } from './auth-callback';
import { supabase } from './supabase';

export type GoogleSignInResult = { ok: true } | { ok: false; message: string };

// Đăng nhập Google qua Supabase OAuth (PKCE): mở trang xác thực Google bằng trình duyệt hệ thống.
// Sau khi được cấp quyền, Supabase đưa người dùng về app qua auth/callback?code=...; màn hình
// callback đổi code lấy session. Access Token của Google chỉ nằm trong luồng Supabase, app không lưu.
// Tài khoản được tạo tự động ở lần đăng nhập đầu (trigger handle_new_auth_user lấy tên từ Google).
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getAuthCallbackUrl(),
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error || !data?.url) {
    return { ok: false, message: 'Không thể bắt đầu đăng nhập Google. Vui lòng thử lại sau.' };
  }
  try {
    await Linking.openURL(data.url);
    return { ok: true };
  } catch {
    return { ok: false, message: 'Không thể mở trang đăng nhập Google trên thiết bị này.' };
  }
}
