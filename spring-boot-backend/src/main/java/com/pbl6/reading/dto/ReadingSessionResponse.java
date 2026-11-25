package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.ReadingStatus;
import java.math.BigDecimal;
import java.util.UUID;

public record ReadingSessionResponse(UUID id, UUID documentId, ReadingStatus status, long readingSeconds,
        Position position) {
    public record Position(Integer pageNumber, UUID elementId, Integer sentenceIndex, BigDecimal speed) {
    }
}
