package com.pbl6.reading.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.repository.ProfileRepository;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class SupabaseJwtAuthenticationConverterTest {
    private final ProfileRepository repository = org.mockito.Mockito.mock(ProfileRepository.class);
    private final SupabaseJwtAuthenticationConverter converter = new SupabaseJwtAuthenticationConverter(repository);

    @Test
    void mapsDatabaseRoleToSpringAuthority() {
        UUID userId = UUID.randomUUID();
        Profile profile = new Profile();
        profile.setId(userId);
        profile.setRole(AppRole.admin);
        profile.setStatus(AccountStatus.active);
        when(repository.findById(userId)).thenReturn(Optional.of(profile));

        JwtAuthenticationToken authentication = converter.convert(jwt(userId.toString()));

        assertThat(authentication.getAuthorities()).extracting("authority").containsExactly("ROLE_ADMIN");
        assertThat(authentication.getName()).isEqualTo(userId.toString());
    }

    @Test
    void rejectsLockedAccount() {
        UUID userId = UUID.randomUUID();
        Profile profile = new Profile();
        profile.setId(userId);
        profile.setRole(AppRole.user);
        profile.setStatus(AccountStatus.locked);
        when(repository.findById(userId)).thenReturn(Optional.of(profile));

        assertThatThrownBy(() -> converter.convert(jwt(userId.toString())))
            .isInstanceOf(OAuth2AuthenticationException.class);
    }

    private Jwt jwt(String subject) {
        Instant now = Instant.now();
        return new Jwt("token", now, now.plusSeconds(300),
            Map.of("alg", "ES256"), Map.of("sub", subject));
    }
}
