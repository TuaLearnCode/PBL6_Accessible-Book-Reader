import type { AuthError } from '@supabase/supabase-js';

const messages: Record<string, string> = {
  email_not_confirmed: 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.',
  invalid_credentials: 'Email hoặc mật khẩu không đúng.',
  over_email_send_rate_limit: 'Bạn đã yêu cầu gửi email quá nhiều lần. Vui lòng thử lại sau.',
  signup_disabled: 'Hệ thống hiện đang tạm dừng đăng ký tài khoản.',
  user_already_exists: 'Email này đã được đăng ký.',
  weak_password: 'Mật khẩu chưa đáp ứng yêu cầu bảo mật.',
};

export function getAuthErrorMessage(error: AuthError): string {
  return (error.code && messages[error.code]) || 'Không thể xác thực lúc này. Vui lòng thử lại.';
}
