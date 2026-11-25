package com.pbl6.reading.integration.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pbl6.reading.dto.structured.PdfAnalysis;
import com.pbl6.reading.dto.structured.StructuredElement;
import com.pbl6.reading.dto.structured.StructuredPage;
import java.io.InputStream;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Hợp đồng Structured Document: JSON mẫu trong resources/contract được sinh bởi chính ai-service
 * (Pydantic, camelCase) và phải đọc được bằng record của Backend.
 */
class AiContractTest {
    private final ObjectMapper mapper = new ObjectMapper();

    private <T> T read(String name, Class<T> type) throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/contract/" + name)) {
            assertNotNull(in, "thiếu tài nguyên " + name);
            return mapper.readValue(in, type);
        }
    }

    @Test
    void pageJsonFromAiServiceDeserializes() throws Exception {
        StructuredPage page = read("page.json", StructuredPage.class);
        assertEquals(1, page.pageNumber());
        assertFalse(page.failed());
        List<String> types = page.elements().stream().map(StructuredElement::type).toList();
        assertEquals(List.of("title", "paragraph", "formula", "table", "figure", "geometry"), types);

        StructuredElement title = page.elements().get(0);
        assertEquals(0, title.readingOrder());
        assertNotNull(title.boundingBox());

        StructuredElement formula = page.elements().get(2);
        assertNotNull(formula.spokenText());

        StructuredElement table = page.elements().get(3);
        assertEquals(2, table.table().rows());
        assertEquals(List.of("An", "20"), table.table().cells().get(1));

        assertEquals("chart", page.elements().get(4).figure().kind());
        assertEquals(List.of("tam giác"), page.elements().get(5).geometry().shapes());
    }

    @Test
    void analysisJsonFromAiServiceDeserializes() throws Exception {
        PdfAnalysis analysis = read("analysis.json", PdfAnalysis.class);
        assertEquals("text_layer", analysis.pdfKind());
        assertEquals(1, analysis.pageCount());
        assertEquals(1, analysis.pages().get(0).pageNumber());
    }
}
