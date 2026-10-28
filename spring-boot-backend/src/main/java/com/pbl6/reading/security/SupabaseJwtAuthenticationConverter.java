package com.pbl6.reading.security;

import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.repository.ProfileRepository;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

@Component
@org.springframework.context.annotation.Profile("connected")
public class SupabaseJwtAuthenticationConverter implements Converter<Jwt, JwtAuthenticationToken> {
    private final ProfileRepository profileRepository;

    public SupabaseJwtAuthenticationConverter(ProfileRepository profileRepository) {
        this.profileRepository = profileRepository;
    }

    @Override
    public JwtAuthenticationToken convert(Jwt jwt) {
        UUID userId;
        try {
            userId = UUID.fromString(jwt.getSubject());
        } catch (RuntimeException exception) {
            throw invalidToken("JWT subject không phải UUID hợp lệ");
        }

        Profile profile = profileRepository.findById(userId)
            .orElseThrow(() -> invalidToken("Không tìm thấy hồ sơ người dùng"));
        if (profile.getStatus() != AccountStatus.active) {
            throw invalidToken("Tài khoản đã bị khóa");
        }

        String authority = "ROLE_" + profile.getRole().name().toUpperCase(Locale.ROOT);
        return new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority(authority)), jwt.getSubject());
    }

    private OAuth2AuthenticationException invalidToken(String description) {
        return new OAuth2AuthenticationException(new OAuth2Error("invalid_token"), description);
    }
}
