import type { AuthError } from '@supabase/supabase-js';

const messages: Record<string, string> = {
  email_not_confirmed: 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.',
  invalid_credentials: 'Email hoặc mật khẩu không đúng.',
  otp_expired: 'Liên kết xác nhận đã hết hạn hoặc đã được dùng. Hãy yêu cầu gửi lại email xác nhận.',
  flow_state_not_found: 'Không thể xác nhận trên thiết bị này. Hãy mở liên kết trên đúng điện thoại đã đăng ký, hoặc gửi lại email.',
  flow_state_expired: 'Phiên xác nhận đã hết hạn. Hãy yêu cầu gửi lại email xác nhận.',
  same_password: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  over_email_send_rate_limit: 'Bạn đã yêu cầu gửi email quá nhiều lần. Vui lòng thử lại sau.',
  signup_disabled: 'Hệ thống hiện đang tạm dừng đăng ký tài khoản.',
  user_already_exists: 'Email này đã được đăng ký.',
  weak_password: 'Mật khẩu cần ít nhất 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.',
};

export function getAuthErrorMessage(error: AuthError): string {
  return (error.code && messages[error.code]) || 'Không thể xác thực lúc này. Vui lòng thử lại.';
}
