package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record DocumentDetailResponse(
        UUID id,
        String title,
        DocumentSource sourceType,
        DocumentStatus status,
        Integer pageCount,
        String pdfKind,
        String errorMessage,
        Instant createdAt,
        List<PageSummaryResponse> pages) {
}
