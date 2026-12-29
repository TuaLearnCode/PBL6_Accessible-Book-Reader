package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.ModerationRequest;
import com.pbl6.reading.dto.ModerationResponse;
import com.pbl6.reading.service.ModerationService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Sau khi nhận diện xong văn bản (ảnh chụp, ảnh thư viện, PDF), app gửi văn bản để kiểm tra nội dung. */
@RestController
@Profile("connected")
@RequestMapping("/api/v1/moderation")
public class ModerationController {
    private final ModerationService moderationService;

    public ModerationController(ModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @PostMapping("/classify")
    public ApiResponse<ModerationResponse> classify(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ModerationRequest request) {
        return ApiResponse.of(moderationService.classify(UUID.fromString(jwt.getSubject()), request));
    }
}
