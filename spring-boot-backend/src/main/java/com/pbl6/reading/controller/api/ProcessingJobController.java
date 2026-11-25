package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.JobResponse;
import com.pbl6.reading.service.DocumentContentService;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("connected")
@RequestMapping("/api/v1/processing-jobs")
public class ProcessingJobController {
    private final DocumentContentService contentService;

    public ProcessingJobController(DocumentContentService contentService) {
        this.contentService = contentService;
    }

    @GetMapping("/{jobId}")
    public ApiResponse<JobResponse> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID jobId) {
        return ApiResponse.of(contentService.getJob(UUID.fromString(jwt.getSubject()), jobId));
    }
}
