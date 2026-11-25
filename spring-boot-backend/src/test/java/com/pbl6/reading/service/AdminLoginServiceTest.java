package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.integration.supabase.SupabaseAuthClient;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.security.SupabaseJwtAuthenticationConverter;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

class AdminLoginServiceTest {
    private final UUID id = UUID.randomUUID();
    private SupabaseAuthClient client;
    private JwtDecoder decoder;
    private ProfileRepository profiles;
    private AdminLoginService service;

    @BeforeEach
    void setUp() {
        client = mock(SupabaseAuthClient.class);
        decoder = mock(JwtDecoder.class);
        profiles = mock(ProfileRepository.class);
        service = new AdminLoginService(client, decoder, new SupabaseJwtAuthenticationConverter(profiles));
        when(client.configured()).thenReturn(true);
        when(client.signIn(anyString(), anyString())).thenReturn("token");
        Jwt jwt = Jwt.withTokenValue("token").header("alg", "ES256").subject(id.toString())
            .claim("email", "admin@x.vn").issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60)).build();
        when(decoder.decode("token")).thenReturn(jwt);
    }

    private void profile(AppRole role, AccountStatus status) {
        Profile profile = new Profile();
        profile.setId(id);
        profile.setRole(role);
        profile.setStatus(status);
        when(profiles.findById(id)).thenReturn(Optional.of(profile));
    }

    private String failure(String email, String password) {
        return assertThrows(AdminLoginException.class, () -> service.login(email, password)).getMessage();
    }

    @Test
    void activeAdminLogsIn() {
        profile(AppRole.admin, AccountStatus.active);
        var principal = service.login("  admin@x.vn ", "secret");
        assertEquals(id, principal.id());
        assertEquals("admin@x.vn", principal.email());
        assertEquals(id.toString(), principal.getName());
        verify(client).signIn("admin@x.vn", "secret");
    }

    @Test
    void normalUserIsRejected() {
        profile(AppRole.user, AccountStatus.active);
        assertEquals(AdminLoginService.NOT_ADMIN, failure("u@x.vn", "pw"));
    }

    @Test
    void lockedAdminIsRejected() {
        profile(AppRole.admin, AccountStatus.locked);
        assertEquals(AdminLoginService.LOCKED, failure("a@x.vn", "pw"));
    }

    @Test
    void unknownProfileIsRejected() {
        when(profiles.findById(id)).thenReturn(Optional.empty());
        assertEquals(AdminLoginService.INVALID, failure("a@x.vn", "pw"));
    }

    @Test
    void wrongPasswordGivesGenericMessage() {
        when(client.signIn(anyString(), anyString()))
            .thenThrow(new SupabaseAuthClient.InvalidCredentialsException("x"));
        assertEquals(AdminLoginService.INVALID, failure("a@x.vn", "bad"));
        verify(decoder, never()).decode(any());
    }

    @Test
    void supabaseOutageAndBadTokenAreReportedAsUnavailable() {
        when(client.signIn(anyString(), anyString()))
            .thenThrow(new SupabaseAuthClient.SupabaseAuthException("down", null));
        assertEquals(AdminLoginService.UNAVAILABLE, failure("a@x.vn", "pw"));

        org.mockito.Mockito.doReturn("token").when(client).signIn(anyString(), anyString());
        org.mockito.Mockito.doThrow(new JwtException("chữ ký sai")).when(decoder).decode("token");
        assertEquals(AdminLoginService.UNAVAILABLE, failure("a@x.vn", "pw"));
    }

    @Test
    void missingAnonKeyAndBlankInputAreRejectedWithoutCallingSupabase() {
        when(client.configured()).thenReturn(false);
        assertEquals(AdminLoginService.NOT_CONFIGURED, failure("a@x.vn", "pw"));
        when(client.configured()).thenReturn(true);
        assertEquals(AdminLoginService.INVALID, failure(" ", "pw"));
        assertEquals(AdminLoginService.INVALID, failure("a@x.vn", ""));
        assertEquals(AdminLoginService.INVALID, failure(null, null));
        verify(client, never()).signIn(anyString(), anyString());
    }
}
