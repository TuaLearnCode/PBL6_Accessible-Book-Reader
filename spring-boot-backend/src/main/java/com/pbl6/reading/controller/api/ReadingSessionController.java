package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.CommandLogResponse;
import com.pbl6.reading.dto.CreateReadingSessionRequest;
import com.pbl6.reading.dto.LogCommandRequest;
import com.pbl6.reading.dto.ReadingSessionResponse;
import com.pbl6.reading.dto.UpdatePositionRequest;
import com.pbl6.reading.service.ReadingSessionService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("connected")
@RequestMapping("/api/v1/reading-sessions")
public class ReadingSessionController {
    private final ReadingSessionService service;

    public ReadingSessionController(ReadingSessionService service) {
        this.service = service;
    }

    @PostMapping
    public ApiResponse<ReadingSessionResponse> start(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateReadingSessionRequest request) {
        return ApiResponse.of(service.start(UUID.fromString(jwt.getSubject()), request.documentId()));
    }

    @GetMapping("/{sessionId}")
    public ApiResponse<ReadingSessionResponse> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID sessionId) {
        return ApiResponse.of(service.get(UUID.fromString(jwt.getSubject()), sessionId));
    }

    @PatchMapping("/{sessionId}/position")
    public ApiResponse<ReadingSessionResponse> updatePosition(@AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID sessionId, @Valid @RequestBody UpdatePositionRequest request) {
        return ApiResponse.of(service.updatePosition(UUID.fromString(jwt.getSubject()), sessionId, request));
    }

    @PostMapping("/{sessionId}/commands")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CommandLogResponse> logCommand(@AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID sessionId, @Valid @RequestBody LogCommandRequest request) {
        return ApiResponse.of(service.logCommand(UUID.fromString(jwt.getSubject()), sessionId, request));
    }

    @GetMapping("/{sessionId}/commands")
    public ApiResponse<List<CommandLogResponse>> commands(@AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID sessionId) {
        return ApiResponse.of(service.commands(UUID.fromString(jwt.getSubject()), sessionId));
    }
}
