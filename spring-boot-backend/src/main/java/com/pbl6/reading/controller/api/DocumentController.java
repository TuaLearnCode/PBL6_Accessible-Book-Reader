package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.DocumentResponse;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.service.DocumentService;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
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

    public DocumentController(DocumentService documentService) {
        this.documentService = documentService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<?> upload(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("file") MultipartFile file,
            @RequestParam("sourceType") DocumentSource sourceType) {
        UUID ownerId = UUID.fromString(jwt.getSubject());
        if (sourceType == DocumentSource.camera) {
            return ApiResponse.of(documentService.uploadCamera(ownerId, file));
        }
        return ApiResponse.of(documentService.upload(ownerId, file, sourceType));
    }

    @GetMapping
    public ApiResponse<List<DocumentResponse>> listMine(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.of(documentService.listByOwner(UUID.fromString(jwt.getSubject())));
    }
}
