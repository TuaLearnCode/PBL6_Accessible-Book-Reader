package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.AdminDocumentDetailResponse;
import com.pbl6.reading.dto.AdminDocumentResponse;
import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.service.AdminDocumentService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin: quản lý tài liệu (chỉ ROLE_ADMIN). */
@Validated
@RestController
@Profile("connected")
@RequestMapping("/api/v1/admin/documents")
public class AdminDocumentController {
    private final AdminDocumentService service;

    public AdminDocumentController(AdminDocumentService service) {
        this.service = service;
    }

    @GetMapping
    public ApiResponse<PageResponse<AdminDocumentResponse>> list(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
            @RequestParam(required = false) DocumentStatus status,
            @RequestParam(required = false) UUID ownerId,
            @RequestParam(required = false, name = "q") String query) {
        return ApiResponse.of(service.list(page, size, status, ownerId, query));
    }

    @GetMapping("/{documentId}")
    public ApiResponse<AdminDocumentDetailResponse> get(@PathVariable UUID documentId) {
        return ApiResponse.of(service.get(documentId));
    }

    /** Xóa tài liệu cùng toàn bộ dữ liệu liên quan (DB, Cloudinary, thư mục local). */
    @DeleteMapping("/{documentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID documentId) {
        service.delete(UUID.fromString(jwt.getSubject()), documentId);
    }
}
