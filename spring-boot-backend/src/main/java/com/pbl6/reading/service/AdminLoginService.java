package com.pbl6.reading.service;

import com.pbl6.reading.integration.supabase.SupabaseAuthClient;
import com.pbl6.reading.security.AdminPrincipal;
import com.pbl6.reading.security.SupabaseJwtAuthenticationConverter;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Service;

/**
 * Đăng nhập web Admin: Supabase xác thực email/mật khẩu, sau đó access token được kiểm tra bằng đúng bộ giải
 * mã JWT và bộ chuyển đổi quyền của API (chữ ký, issuer, audience, tài khoản không bị khóa) và phải có ROLE_ADMIN.
 */
@Service
@Profile("connected")
public class AdminLoginService {
    private static final Logger log = LoggerFactory.getLogger(AdminLoginService.class);

    public static final String INVALID = "Email hoặc mật khẩu không đúng.";
    public static final String NOT_ADMIN = "Tài khoản này không có quyền quản trị.";
    public static final String LOCKED = "Tài khoản đã bị khóa.";
    public static final String UNAVAILABLE = "Không thể xác thực lúc này. Vui lòng thử lại sau.";
    public static final String NOT_CONFIGURED =
        "Chưa cấu hình SUPABASE_ANON_KEY nên chưa thể đăng nhập web quản trị.";

    private final SupabaseAuthClient authClient;
    private final JwtDecoder jwtDecoder;
    private final SupabaseJwtAuthenticationConverter converter;

    public AdminLoginService(SupabaseAuthClient authClient, JwtDecoder jwtDecoder,
            SupabaseJwtAuthenticationConverter converter) {
        this.authClient = authClient;
        this.jwtDecoder = jwtDecoder;
        this.converter = converter;
    }

    public AdminPrincipal login(String email, String password) {
        if (email == null || email.isBlank() || password == null || password.isEmpty()) {
            throw new AdminLoginException(INVALID);
        }
        if (!authClient.configured()) {
            throw new AdminLoginException(NOT_CONFIGURED);
        }
        String token;
        try {
            token = authClient.signIn(email.trim(), password);
        } catch (SupabaseAuthClient.InvalidCredentialsException exception) {
            throw new AdminLoginException(INVALID);
        } catch (RuntimeException exception) {
            log.warn("Đăng nhập Admin: lỗi gọi Supabase Auth: {}", exception.getMessage());
            throw new AdminLoginException(UNAVAILABLE);
        }
        Jwt jwt;
        try {
            jwt = jwtDecoder.decode(token);
        } catch (JwtException exception) {
            log.warn("Đăng nhập Admin: access token không hợp lệ: {}", exception.getMessage());
            throw new AdminLoginException(UNAVAILABLE);
        }
        var authentication = convert(jwt);
        boolean admin = authentication.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority).anyMatch("ROLE_ADMIN"::equals);
        if (!admin) {
            throw new AdminLoginException(NOT_ADMIN);
        }
        String claimEmail = jwt.getClaimAsString("email");
        return new AdminPrincipal(UUID.fromString(jwt.getSubject()), claimEmail == null ? email.trim() : claimEmail);
    }

    private org.springframework.security.authentication.AbstractAuthenticationToken convert(Jwt jwt) {
        try {
            return converter.convert(jwt);
        } catch (OAuth2AuthenticationException exception) {
            // Converter từ chối tài khoản bị khóa hoặc không có hồ sơ.
            String detail = exception.getMessage();
            throw new AdminLoginException(detail != null && detail.contains("khóa") ? LOCKED : INVALID);
        }
    }
}
