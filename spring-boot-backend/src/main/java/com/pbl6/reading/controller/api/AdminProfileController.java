package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.ProfileResponse;
import com.pbl6.reading.service.ProfileService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.context.annotation.Profile;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@Profile("connected")
@RequestMapping("/api/v1/admin/profiles")
public class AdminProfileController {
    private final ProfileService profileService;

    public AdminProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    @GetMapping
    public ApiResponse<PageResponse<ProfileResponse>> findAll(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return ApiResponse.of(profileService.findAll(page, size));
    }
}
