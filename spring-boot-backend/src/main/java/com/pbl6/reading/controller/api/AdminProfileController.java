package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.AdminDocumentResponse;
import com.pbl6.reading.dto.AdminUserDetailResponse;
import com.pbl6.reading.dto.AdminUserResponse;
import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.ProfileResponse;
import com.pbl6.reading.dto.ReadingHistoryItem;
import com.pbl6.reading.dto.UpdateAccountStatusRequest;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.service.AdminDocumentService;
import com.pbl6.reading.service.AdminUserService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Admin: quản lý người dùng (chỉ ROLE_ADMIN, xem SecurityConfig). */
@Validated
@RestController
@Profile("connected")
@RequestMapping("/api/v1/admin/profiles")
public class AdminProfileController {
    private final AdminUserService userService;
    private final AdminDocumentService documentService;

    public AdminProfileController(AdminUserService userService, AdminDocumentService documentService) {
        this.userService = userService;
        this.documentService = documentService;
    }

    @GetMapping
    public ApiResponse<PageResponse<AdminUserResponse>> findAll(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
            @RequestParam(required = false) AccountStatus status,
            @RequestParam(required = false) AppRole role,
            @RequestParam(required = false, name = "q") String query) {
        return ApiResponse.of(userService.list(page, size, status, role, query));
    }

    @GetMapping("/{userId}")
    public ApiResponse<AdminUserDetailResponse> get(@PathVariable UUID userId) {
        return ApiResponse.of(userService.get(userId));
    }

    /** Khóa hoặc kích hoạt lại tài khoản. */
    @PatchMapping("/{userId}/status")
    public ApiResponse<ProfileResponse> changeStatus(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID userId,
            @Valid @RequestBody UpdateAccountStatusRequest request) {
        return ApiResponse.of(userService.changeStatus(UUID.fromString(jwt.getSubject()), userId, request));
    }

    @GetMapping("/{userId}/reading-history")
    public ApiResponse<List<ReadingHistoryItem>> readingHistory(@PathVariable UUID userId) {
        return ApiResponse.of(userService.readingHistory(userId));
    }

    @GetMapping("/{userId}/documents")
    public ApiResponse<PageResponse<AdminDocumentResponse>> documents(@PathVariable UUID userId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return ApiResponse.of(documentService.list(page, size, null, userId, null));
    }
}
