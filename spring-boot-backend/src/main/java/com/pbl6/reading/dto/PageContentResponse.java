package com.pbl6.reading.dto;

import java.util.List;
import java.util.UUID;

public record PageContentResponse(
        UUID pageId,
        int pageNumber,
        String status,
        String errorMessage,
        String summary,
        List<ElementResponse> elements) {
}
