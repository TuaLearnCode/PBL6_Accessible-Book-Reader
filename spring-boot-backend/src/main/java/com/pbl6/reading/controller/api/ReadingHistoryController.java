package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.ReadingHistoryItem;
import com.pbl6.reading.service.ReadingSessionService;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("connected")
@RequestMapping("/api/v1/reading-history")
public class ReadingHistoryController {
    private final ReadingSessionService service;

    public ReadingHistoryController(ReadingSessionService service) {
        this.service = service;
    }

    @GetMapping
    public ApiResponse<List<ReadingHistoryItem>> history(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.of(service.history(UUID.fromString(jwt.getSubject())));
    }
}
