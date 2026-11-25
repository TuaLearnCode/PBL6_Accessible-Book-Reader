package com.pbl6.reading.security;

import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.repository.ProfileRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.UUID;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Kiểm tra lại tài khoản ở mỗi request của web Admin: nếu admin bị khóa, bị hạ quyền hoặc bị xóa thì
 * hủy session ngay (không đợi hết hạn). Cố ý không phải bean để Spring Boot không đăng ký cho mọi request.
 */
public class AdminSessionRevalidationFilter extends OncePerRequestFilter {
    private final ProfileRepository profileRepository;

    public AdminSessionRevalidationFilter(ProfileRepository profileRepository) {
        this.profileRepository = profileRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken) && !stillAdmin(authentication)) {
            SecurityContextHolder.clearContext();
            HttpSession session = request.getSession(false);
            if (session != null) {
                session.invalidate();
            }
        }
        chain.doFilter(request, response);
    }

    private boolean stillAdmin(Authentication authentication) {
        try {
            UUID id = UUID.fromString(authentication.getName());
            return profileRepository.findById(id)
                .filter(profile -> profile.getStatus() == AccountStatus.active && profile.getRole() == AppRole.admin)
                .isPresent();
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }
}
