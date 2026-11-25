package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.VisionDescribeRequest;
import com.pbl6.reading.dto.VisionDescribeResponse;
import com.pbl6.reading.service.VisionService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Camera-mode: app gửi ảnh cắt hình/biểu đồ/công thức/bảng để AI mô tả bằng tiếng Việt. */
@RestController
@Profile("connected")
@RequestMapping("/api/v1/vision")
public class VisionController {
    private final VisionService visionService;

    public VisionController(VisionService visionService) {
        this.visionService = visionService;
    }

    @PostMapping("/describe")
    public ApiResponse<VisionDescribeResponse> describe(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody VisionDescribeRequest request) {
        return ApiResponse.of(visionService.describe(UUID.fromString(jwt.getSubject()), request));
    }
}
