package com.pbl6.reading.integration.supabase;

/** Đăng nhập bằng email/mật khẩu qua Supabase Auth (dùng cho web Admin). */
public interface SupabaseAuthClient {
    /** Đã cấu hình khóa anon (SUPABASE_ANON_KEY) chưa. */
    boolean configured();

    /**
     * @return access token (JWT) của Supabase
     * @throws InvalidCredentialsException sai email/mật khẩu hoặc tài khoản chưa xác minh
     * @throws SupabaseAuthException Supabase không phản hồi hoặc lỗi khác
     */
    String signIn(String email, String password);

    class InvalidCredentialsException extends RuntimeException {
        public InvalidCredentialsException(String message) {
            super(message);
        }
    }

    class SupabaseAuthException extends RuntimeException {
        public SupabaseAuthException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
