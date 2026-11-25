package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Một phần tử của trang trong Structured Document (hợp đồng với ai-service). */
@JsonIgnoreProperties(ignoreUnknown = true)
public record StructuredElement(
        String elementId,
        String type,
        int readingOrder,
        String text,
        String spokenText,
        StructuredBox boundingBox,
        Double confidence,
        String latex,
        StructuredTable table,
        StructuredFigure figure,
        StructuredGeometry geometry) {
}
