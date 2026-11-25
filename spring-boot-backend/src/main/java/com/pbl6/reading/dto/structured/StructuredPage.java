package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record StructuredPage(
        int pageNumber,
        double width,
        double height,
        String status,
        String error,
        List<StructuredElement> elements) {

    public boolean failed() {
        return "failed".equals(status);
    }

    public static StructuredPage failed(int pageNumber, String error) {
        return new StructuredPage(pageNumber, 0, 0, "failed", error, List.of());
    }
}
