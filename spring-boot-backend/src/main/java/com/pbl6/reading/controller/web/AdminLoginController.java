package com.pbl6.reading.controller.web;

import com.pbl6.reading.security.AdminPrincipal;
import com.pbl6.reading.security.LoginThrottle;
import com.pbl6.reading.service.AdminLoginException;
import com.pbl6.reading.service.AdminLoginService;
import com.pbl6.reading.service.SystemLogWriter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Đăng nhập web Admin bằng session (đăng xuất do Spring Security xử lý ở POST /admin/logout). */
@Controller
@Profile("connected")
public class AdminLoginController {
    private static final Logger log = LoggerFactory.getLogger(AdminLoginController.class);
    private static final int MAX_LOGGED_EMAIL = 120;

    private final SecurityContextRepository securityContextRepository = new HttpSessionSecurityContextRepository();
    private final AdminLoginService loginService;
    private final LoginThrottle throttle;
    private final SystemLogWriter logWriter;

    public AdminLoginController(AdminLoginService loginService, LoginThrottle throttle, SystemLogWriter logWriter) {
        this.loginService = loginService;
        this.throttle = throttle;
        this.logWriter = logWriter;
    }

    @GetMapping("/admin/login")
    public String form(Authentication authentication, @RequestParam(required = false) String logout,
            @RequestParam(required = false) String expired, Model model) {
        if (authentication != null && authentication.getPrincipal() instanceof AdminPrincipal) {
            return "redirect:/admin";
        }
        model.addAttribute("loggedOut", logout != null);
        model.addAttribute("expired", expired != null);
        return "admin/login";
    }

    @PostMapping("/admin/login")
    public String submit(@RequestParam String email, @RequestParam String password, HttpServletRequest request,
            HttpServletResponse response, Model model) {
        String key = request.getRemoteAddr();
        if (throttle.isBlocked(key)) {
            return failure(model, email, response, 429,
                "Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 10 phút.");
        }
        try {
            AdminPrincipal principal = loginService.login(email, password);
            throttle.reset(key);
            startSession(principal, request, response);
            audit(SystemLogWriter.INFO, "admin_login", "Quản trị viên đăng nhập: " + principal.email(),
                principal, Map.of("ip", key));
            return "redirect:/admin";
        } catch (AdminLoginException exception) {
            if (!AdminLoginService.UNAVAILABLE.equals(exception.getMessage())
                    && !AdminLoginService.NOT_CONFIGURED.equals(exception.getMessage())) {
                throttle.recordFailure(key);
            }
            Map<String, Object> context = new HashMap<>();
            context.put("email", email == null ? "" : email.trim().substring(0, Math.min(MAX_LOGGED_EMAIL, email.trim().length())));
            context.put("ip", key);
            context.put("reason", exception.getMessage());
            audit(SystemLogWriter.WARNING, "admin_login_failed", "Đăng nhập web Admin thất bại", null, context);
            return failure(model, email, response, 401, exception.getMessage());
        }
    }

    private String failure(Model model, String email, HttpServletResponse response, int status, String message) {
        response.setStatus(status);
        model.addAttribute("error", message);
        model.addAttribute("email", email);
        return "admin/login";
    }

    private void startSession(AdminPrincipal principal, HttpServletRequest request, HttpServletResponse response) {
        if (request.getSession(false) != null) {
            request.changeSessionId(); // chống session fixation
        } else {
            request.getSession(true);
        }
        Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(principal, null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);
    }

    /** Nhật ký chỉ là phụ trợ: lỗi ghi log không được làm hỏng đăng nhập. */
    private void audit(String level, String event, String message, AdminPrincipal actor, Map<String, Object> context) {
        try {
            logWriter.log(level, event, message, actor == null ? null : actor.id(), context);
        } catch (RuntimeException exception) {
            log.warn("Không ghi được nhật ký {}: {}", event, exception.getMessage());
        }
    }
}
