package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.DocumentDetailResponse;
import com.pbl6.reading.dto.PageContentResponse;
import com.pbl6.reading.dto.SummaryResponse;
import com.pbl6.reading.dto.DocumentResponse;
import com.pbl6.reading.dto.UploadResponse;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.service.DocumentContentService;
import com.pbl6.reading.service.DocumentService;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("connected")
@RequestMapping("/api/v1/documents")
public class DocumentController {
    private final DocumentService documentService;
    private final DocumentContentService contentService;

    public DocumentController(DocumentService documentService, DocumentContentService contentService) {
        this.documentService = documentService;
        this.contentService = contentService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> upload(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("file") MultipartFile file,
            @RequestParam("sourceType") DocumentSource sourceType) {
        // Chỉ nhận PDF. Camera-mode (phát hiện trang, OCR, lưu trữ) chạy hoàn toàn trên ứng dụng Android.
        return ApiResponse.of(documentService.upload(UUID.fromString(jwt.getSubject()), file, sourceType));
    }

    @GetMapping
    public ApiResponse<List<DocumentResponse>> listMine(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.of(documentService.listByOwner(UUID.fromString(jwt.getSubject())));
    }

    @GetMapping("/{documentId}")
    public ApiResponse<DocumentDetailResponse> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID documentId) {
        return ApiResponse.of(contentService.getDocument(UUID.fromString(jwt.getSubject()), documentId));
    }

    @GetMapping("/{documentId}/pages/{pageNumber}")
    public ApiResponse<PageContentResponse> getPage(@AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID documentId, @PathVariable int pageNumber) {
        return ApiResponse.of(contentService.getPage(UUID.fromString(jwt.getSubject()), documentId, pageNumber));
    }

    @PostMapping("/{documentId}/pages/{pageNumber}/summary")
    public ApiResponse<SummaryResponse> summarize(@AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID documentId, @PathVariable int pageNumber) {
        return ApiResponse.of(contentService.summarizePage(UUID.fromString(jwt.getSubject()), documentId, pageNumber));
    }
}
