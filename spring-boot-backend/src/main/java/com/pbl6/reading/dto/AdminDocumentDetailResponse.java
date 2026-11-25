package com.pbl6.reading.dto;

import java.util.List;

public record AdminDocumentDetailResponse(
        AdminDocumentResponse document,
        List<PageSummaryResponse> pages,
        List<AdminJobResponse> jobs) {
}
