package com.pbl6.reading.security;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pbl6.reading.controller.web.AdminDashboardController;
import com.pbl6.reading.controller.web.AdminFormat;
import com.pbl6.reading.controller.web.AdminLoginController;
import com.pbl6.reading.dto.AiStatsResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.SystemStatusResponse;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.service.AdminLoginException;
import com.pbl6.reading.service.AdminLoginService;
import com.pbl6.reading.service.AdminMonitoringService;
import com.pbl6.reading.service.SystemLogWriter;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** Chuỗi bảo mật thật của web Admin: đăng nhập bằng session, CSRF, thu hồi phiên khi tài khoản đổi trạng thái. */
@WebMvcTest(controllers = {AdminLoginController.class, AdminDashboardController.class})
@ActiveProfiles("connected")
@Import({AdminWebSecurityConfig.class, AdminFormat.class, LoginThrottle.class})
class AdminWebSecurityTest {
    private static final Pattern CSRF = Pattern.compile("name=\"_csrf\" value=\"([^\"]+)\"");

    private final UUID adminId = UUID.randomUUID();

    @Autowired MockMvc mvc;
    @Autowired LoginThrottle throttle;
    @MockBean ProfileRepository profiles;
    @MockBean AdminLoginService loginService;
    @MockBean SystemLogWriter logWriter;
    @MockBean AdminMonitoringService monitoring;

    @BeforeEach
    void stubs() {
        throttle.reset("127.0.0.1"); // bean dùng chung giữa các test; MockMvc luôn đến từ 127.0.0.1
        setProfile(AppRole.admin, AccountStatus.active);
        when(monitoring.systemStatus()).thenReturn(new SystemStatusResponse(Instant.now(), "UP", 1, 0, 0, 0, 0, 0, 0));
        when(monitoring.aiStats(7)).thenReturn(new AiStatsResponse(7, Instant.now(),
            new AiStatsResponse.Documents(0, 0, 0, 0, 0, null), new AiStatsResponse.Jobs(0, 0, 0, 0, 0, null, null, 0),
            new AiStatsResponse.Pages(0, 0, 0, null)));
        when(monitoring.jobs(any(Integer.class), any(Integer.class), any(), any()))
            .thenReturn(new PageResponse<>(List.of(), 0, 5, 0, 1, true));
        when(monitoring.logs(any(Integer.class), any(Integer.class), any(), any(), any(), any()))
            .thenReturn(new PageResponse<>(List.of(), 0, 5, 0, 1, true));
    }

    private void setProfile(AppRole role, AccountStatus status) {
        Profile profile = new Profile();
        profile.setId(adminId);
        profile.setRole(role);
        profile.setStatus(status);
        when(profiles.findById(adminId)).thenReturn(Optional.of(profile));
    }

    /** Mở trang đăng nhập bằng session mới và lấy CSRF token trong form. */
    private String csrf(MockHttpSession session) throws Exception {
        String html = mvc.perform(get("/admin/login").session(session)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        Matcher matcher = CSRF.matcher(html);
        assertTrue(matcher.find(), "form đăng nhập phải có CSRF token");
        return matcher.group(1);
    }

    private MockHttpSession login() throws Exception {
        when(loginService.login("admin@x.vn", "pw")).thenReturn(new AdminPrincipal(adminId, "admin@x.vn"));
        MockHttpSession session = new MockHttpSession();
        String token = csrf(session);
        mvc.perform(post("/admin/login").session(session).param("_csrf", token)
                .param("email", "admin@x.vn").param("password", "pw"))
            .andExpect(status().is3xxRedirection())
            .andExpect(redirectedUrl("/admin"));
        return session;
    }

    @Test
    void anonymousUsersAreSentToTheLoginPage() throws Exception {
        mvc.perform(get("/admin")).andExpect(status().is3xxRedirection())
            .andExpect(header().string("Location", containsString("/admin/login")));
        mvc.perform(get("/admin/users")).andExpect(status().is3xxRedirection());
    }

    @Test
    void loginPageAndAssetsArePublicWithSecurityHeaders() throws Exception {
        mvc.perform(get("/admin/login")).andExpect(status().isOk())
            .andExpect(content().string(containsString("Đăng nhập")))
            .andExpect(header().string("Content-Security-Policy", containsString("default-src 'self'")))
            .andExpect(header().string("X-Frame-Options", "DENY"));
        mvc.perform(get("/admin/assets/admin.css")).andExpect(status().isOk());
        mvc.perform(get("/admin/assets/admin.js")).andExpect(status().isOk());
    }

    @Test
    void loginPostWithoutCsrfTokenIsSentBackToLoginWithoutAuthenticating() throws Exception {
        mvc.perform(post("/admin/login").param("email", "admin@x.vn").param("password", "pw"))
            .andExpect(status().is3xxRedirection())
            .andExpect(header().string("Location", containsString("/admin/login?expired")));
        verify(loginService, org.mockito.Mockito.never()).login(anyString(), anyString());
    }

    @Test
    void successfulLoginCreatesASessionThatOpensTheDashboard() throws Exception {
        MockHttpSession session = login();
        assertNotNull(session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY));

        mvc.perform(get("/admin").session(session)).andExpect(status().isOk())
            .andExpect(content().string(containsString("Tổng quan hệ thống")))
            .andExpect(content().string(containsString("admin@x.vn")));
        // đã đăng nhập thì trang đăng nhập chuyển về tổng quan
        mvc.perform(get("/admin/login").session(session)).andExpect(redirectedUrl("/admin"));
    }

    @Test
    void sessionEndsImmediatelyWhenTheAdminIsLockedOrDemoted() throws Exception {
        MockHttpSession session = login();
        mvc.perform(get("/admin").session(session)).andExpect(status().isOk());

        setProfile(AppRole.admin, AccountStatus.locked);
        mvc.perform(get("/admin").session(session)).andExpect(status().is3xxRedirection())
            .andExpect(header().string("Location", containsString("/admin/login")));

        MockHttpSession second = login();
        setProfile(AppRole.user, AccountStatus.active);
        mvc.perform(get("/admin").session(second)).andExpect(status().is3xxRedirection());
    }

    @Test
    void wrongPasswordShows401WithoutCreatingASession() throws Exception {
        when(loginService.login("admin@x.vn", "bad")).thenThrow(new AdminLoginException(AdminLoginService.INVALID));
        MockHttpSession session = new MockHttpSession();
        String token = csrf(session);

        mvc.perform(post("/admin/login").session(session).param("_csrf", token)
                .param("email", "admin@x.vn").param("password", "bad"))
            .andExpect(status().isUnauthorized())
            .andExpect(content().string(containsString(AdminLoginService.INVALID)));
        assertEquals(null, session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY));
        mvc.perform(get("/admin").session(session)).andExpect(status().is3xxRedirection());
    }

    @Test
    void tooManyFailuresAreThrottled() throws Exception {
        when(loginService.login(anyString(), anyString())).thenThrow(new AdminLoginException(AdminLoginService.INVALID));
        MockHttpSession session = new MockHttpSession();
        String token = csrf(session);
        for (int i = 0; i < LoginThrottle.MAX_FAILURES; i++) {
            mvc.perform(post("/admin/login").session(session).param("_csrf", token)
                    .param("email", "a@x.vn").param("password", "bad" + i))
                .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/admin/login").session(session).param("_csrf", token)
                .param("email", "a@x.vn").param("password", "pw"))
            .andExpect(status().isTooManyRequests())
            .andExpect(content().string(containsString("quá nhiều lần")));
    }

    @Test
    void logoutNeedsCsrfAndEndsTheSession() throws Exception {
        MockHttpSession session = login();
        // Thiếu CSRF: không đăng xuất, chuyển về trang đăng nhập kèm thông báo; phiên vẫn còn nguyên.
        mvc.perform(post("/admin/logout").session(session))
            .andExpect(status().is3xxRedirection())
            .andExpect(header().string("Location", containsString("/admin/login?expired")));

        String html = mvc.perform(get("/admin").session(session)).andReturn().getResponse().getContentAsString();
        Matcher matcher = CSRF.matcher(html);
        assertTrue(matcher.find(), "nút đăng xuất phải kèm CSRF token");
        mvc.perform(post("/admin/logout").session(session).param("_csrf", matcher.group(1)))
            .andExpect(status().is3xxRedirection())
            .andExpect(header().string("Location", containsString("/admin/login?logout")));
        mvc.perform(get("/admin").session(session)).andExpect(status().is3xxRedirection());
    }
}
