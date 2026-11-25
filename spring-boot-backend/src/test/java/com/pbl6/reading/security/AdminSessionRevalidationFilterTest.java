package com.pbl6.reading.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.repository.ProfileRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

class AdminSessionRevalidationFilterTest {
    private final UUID id = UUID.randomUUID();
    private ProfileRepository profiles;
    private AdminSessionRevalidationFilter filter;
    private MockHttpServletRequest request;
    private org.springframework.mock.web.MockHttpSession session;

    @BeforeEach
    void setUp() {
        profiles = mock(ProfileRepository.class);
        filter = new AdminSessionRevalidationFilter(profiles);
        request = new MockHttpServletRequest();
        session = (org.springframework.mock.web.MockHttpSession) request.getSession(true);
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
            new AdminPrincipal(id, "a@x.vn"), null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private Profile profile(AppRole role, AccountStatus status) {
        Profile profile = new Profile();
        profile.setId(id);
        profile.setRole(role);
        profile.setStatus(status);
        return profile;
    }

    private void run() throws Exception {
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(request, new MockHttpServletResponse(), chain);
        assertNotNull(chain.getRequest(), "filter phải luôn cho request đi tiếp");
    }

    @Test
    void keepsSessionOfActiveAdmin() throws Exception {
        when(profiles.findById(id)).thenReturn(Optional.of(profile(AppRole.admin, AccountStatus.active)));
        run();
        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
        assertFalse(session.isInvalid());
    }

    @Test
    void dropsSessionWhenAdminIsLocked() throws Exception {
        when(profiles.findById(id)).thenReturn(Optional.of(profile(AppRole.admin, AccountStatus.locked)));
        run();
        assertNull(SecurityContextHolder.getContext().getAuthentication());
        assertTrue(session.isInvalid());
    }

    @Test
    void dropsSessionWhenAdminIsDemotedOrDeleted() throws Exception {
        when(profiles.findById(id)).thenReturn(Optional.of(profile(AppRole.user, AccountStatus.active)));
        run();
        assertNull(SecurityContextHolder.getContext().getAuthentication());

        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
            new AdminPrincipal(id, "a@x.vn"), null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        when(profiles.findById(id)).thenReturn(Optional.empty());
        run();
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void ignoresUnauthenticatedRequests() throws Exception {
        SecurityContextHolder.clearContext();
        run();
        assertEquals(null, SecurityContextHolder.getContext().getAuthentication());
    }
}
