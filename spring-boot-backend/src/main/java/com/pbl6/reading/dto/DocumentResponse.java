package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import java.time.Instant;
import java.util.UUID;

public record DocumentResponse(
        UUID id,
        String title,
        DocumentSource sourceType,
        String originalFileName,
        String mimeType,
        DocumentStatus status,
        Instant createdAt) {
}
