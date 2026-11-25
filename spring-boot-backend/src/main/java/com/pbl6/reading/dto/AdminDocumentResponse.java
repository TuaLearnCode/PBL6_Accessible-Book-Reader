package com.pbl6.reading.dto;

import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import java.time.Instant;
import java.util.UUID;

public record AdminDocumentResponse(
        UUID id,
        String title,
        DocumentSource sourceType,
        DocumentStatus status,
        Integer pageCount,
        String pdfKind,
        String errorMessage,
        UUID ownerId,
        String ownerEmail,
        Instant createdAt,
        Instant updatedAt) {

    /** Cần owner đã được nạp (entity graph) hoặc đang trong transaction. */
    public static AdminDocumentResponse from(Document document) {
        return new AdminDocumentResponse(document.getId(), document.getTitle(), document.getSourceType(),
            document.getStatus(), document.getPageCount(), document.getPdfKind(), document.getErrorMessage(),
            document.getOwner().getId(), document.getOwner().getEmail(), document.getCreatedAt(),
            document.getUpdatedAt());
    }
}
