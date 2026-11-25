package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.ReadingStatus;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import java.util.UUID;

public record UpdatePositionRequest(
        @Min(1) Integer pageNumber,
        UUID elementId,
        @Min(0) Integer sentenceIndex,
        @DecimalMin("0.50") @DecimalMax("3.00") BigDecimal speed,
        ReadingStatus status,
        /** Số giây đã đọc kể từ lần lưu trước (để tính tổng thời gian đọc). */
        @Min(0) @Max(3600) Integer readingSecondsDelta) {
}
