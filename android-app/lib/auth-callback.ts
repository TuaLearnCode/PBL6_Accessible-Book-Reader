import * as Linking from 'expo-linking';

export const AUTH_CALLBACK_PATH = 'auth/callback';

// URL Supabase dùng để đưa người dùng về app; phải nằm trong Redirect URLs của Supabase.
export function getAuthCallbackUrl(): string {
  return Linking.createURL(AUTH_CALLBACK_PATH);
}

// Mã PKCE chỉ gồm ký tự URL-safe; từ chối mọi giá trị lạ trước khi gửi tới Supabase.
export function parseAuthCode(value: string | string[] | undefined): string | null {
  const code = Array.isArray(value) ? value[0] : value;
  return code && /^[A-Za-z0-9._~-]{8,512}$/.test(code) ? code : null;
}

export const AUTH_RESET_PASSWORD_PATH = 'auth/reset-password';

export function getResetPasswordUrl(): string {
  return Linking.createURL(AUTH_RESET_PASSWORD_PATH);
}
