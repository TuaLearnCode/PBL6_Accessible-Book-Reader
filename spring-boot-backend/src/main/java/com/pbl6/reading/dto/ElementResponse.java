package com.pbl6.reading.dto;

import com.pbl6.reading.dto.structured.StructuredBox;
import com.pbl6.reading.dto.structured.StructuredFigure;
import com.pbl6.reading.dto.structured.StructuredGeometry;
import com.pbl6.reading.dto.structured.StructuredTable;
import java.util.UUID;

public record ElementResponse(
        UUID id,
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
