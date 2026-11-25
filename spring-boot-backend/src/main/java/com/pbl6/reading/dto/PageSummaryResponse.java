package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.PageStatus;
import java.util.UUID;

public record PageSummaryResponse(UUID id, int pageNumber, PageStatus status, String errorMessage) {
}
