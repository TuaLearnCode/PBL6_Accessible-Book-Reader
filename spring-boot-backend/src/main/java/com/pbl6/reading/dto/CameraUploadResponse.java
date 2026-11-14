package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.DocumentStatus;
import java.util.UUID;

public record CameraUploadResponse(UUID documentId, UUID pageId, UUID jobId, DocumentStatus status) {
}
