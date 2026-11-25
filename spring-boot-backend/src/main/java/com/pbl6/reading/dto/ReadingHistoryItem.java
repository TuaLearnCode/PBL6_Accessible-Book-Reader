package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.ReadingStatus;
import java.time.Instant;
import java.util.UUID;

/** Một tài liệu đã đọc: vị trí cuối cùng, tổng thời gian đọc và lần đọc gần nhất. */
public record ReadingHistoryItem(
        UUID documentId,
        UUID sessionId,
        String title,
        DocumentStatus documentStatus,
        ReadingStatus status,
        Integer pageNumber,
        UUID elementId,
        Integer sentenceIndex,
        long readingSeconds,
        Instant lastAccessedAt) {
}
