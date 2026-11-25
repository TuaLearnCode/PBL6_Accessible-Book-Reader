package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record PdfAnalysis(String pdfKind, int pageCount, List<PageInfo> pages) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PageInfo(int pageNumber, boolean hasTextLayer) {
    }
}
