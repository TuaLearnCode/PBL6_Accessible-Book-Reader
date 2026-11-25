package com.pbl6.reading.service;

import java.util.UUID;

/** Phát sau khi upload commit để DocumentProcessingService xử lý bất đồng bộ. */
public record DocumentUploadedEvent(UUID documentId, UUID jobId) {
}
