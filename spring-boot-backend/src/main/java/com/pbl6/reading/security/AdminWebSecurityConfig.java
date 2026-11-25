package com.pbl6.reading.security;

import com.pbl6.reading.repository.ProfileRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.access.AccessDeniedHandlerImpl;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;

/**
 * Chuỗi bảo mật riêng cho web Admin (/admin/**): đăng nhập bằng session + CSRF, khác với API stateless dùng JWT.
 * Đăng nhập do AdminLoginController thực hiện (xác thực qua Supabase rồi kiểm tra quyền admin).
 */
@Configuration
@Profile("connected")
public class AdminWebSecurityConfig {
    public static final String LOGIN_PATH = "/admin/login";

    @Bean
    @Order(1)
    SecurityFilterChain adminWebSecurityFilterChain(HttpSecurity http, ProfileRepository profileRepository)
            throws Exception {
        return http
            .securityMatcher("/admin", "/admin/**")
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(LOGIN_PATH, "/admin/assets/**").permitAll()
                .anyRequest().hasRole("ADMIN"))
            .csrf(Customizer.withDefaults())
            .logout(logout -> logout
                .logoutUrl("/admin/logout")
                .logoutSuccessUrl(LOGIN_PATH + "?logout")
                .invalidateHttpSession(true)
                .deleteCookies("JSESSIONID"))
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint(new LoginUrlAuthenticationEntryPoint(LOGIN_PATH))
                .accessDeniedHandler(adminAccessDeniedHandler()))
            .headers(headers -> headers
                .frameOptions(HeadersConfigurer.FrameOptionsConfig::deny)
                .referrerPolicy(referrer -> referrer.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.SAME_ORIGIN))
                .contentSecurityPolicy(csp -> csp.policyDirectives(
                    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'")))
            .addFilterAfter(new AdminSessionRevalidationFilter(profileRepository), SecurityContextHolderFilter.class)
            .build();
    }

    /**
     * Token CSRF thiếu hoặc sai (phiên hết hạn, cookie bị trình duyệt từ chối, trang đăng nhập mở từ bản lưu cũ)
     * không còn hiện trang lỗi 403 mà đưa người dùng về trang đăng nhập kèm lời giải thích.
     * Các trường hợp từ chối quyền khác vẫn trả 403.
     */
    static AccessDeniedHandler adminAccessDeniedHandler() {
        AccessDeniedHandler forbidden = new AccessDeniedHandlerImpl();
        return (request, response, exception) -> {
            if (exception instanceof CsrfException) {
                response.sendRedirect(request.getContextPath() + LOGIN_PATH + "?expired");
                return;
            }
            forbidden.handle(request, response, exception);
        };
    }
}
