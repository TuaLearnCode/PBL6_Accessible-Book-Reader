package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pbl6.reading.dto.structured.StructuredBox;
import com.pbl6.reading.dto.structured.StructuredElement;
import com.pbl6.reading.dto.structured.StructuredFigure;
import com.pbl6.reading.dto.structured.StructuredGeometry;
import com.pbl6.reading.dto.structured.StructuredPage;
import com.pbl6.reading.dto.structured.StructuredTable;
import com.pbl6.reading.entity.DocumentElement;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.DocumentTable;
import com.pbl6.reading.entity.Figure;
import com.pbl6.reading.entity.Formula;
import com.pbl6.reading.entity.enums.ElementType;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentTableRepository;
import com.pbl6.reading.repository.FigureRepository;
import com.pbl6.reading.repository.FormulaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class StructuredDocumentWriterTest {
    private final UUID pageId = UUID.randomUUID();
    private DocumentPageRepository pageRepository;
    private DocumentElementRepository elementRepository;
    private FormulaRepository formulaRepository;
    private FigureRepository figureRepository;
    private DocumentTableRepository tableRepository;
    private StructuredDocumentWriter writer;
    private DocumentPage page;

    @BeforeEach
    void setUp() {
        pageRepository = mock(DocumentPageRepository.class);
        elementRepository = mock(DocumentElementRepository.class);
        formulaRepository = mock(FormulaRepository.class);
        figureRepository = mock(FigureRepository.class);
        tableRepository = mock(DocumentTableRepository.class);
        writer = new StructuredDocumentWriter(pageRepository, elementRepository, formulaRepository,
            figureRepository, tableRepository);
        page = new DocumentPage();
        page.setPageNumber(1);
        when(pageRepository.findById(pageId)).thenReturn(Optional.of(page));
        when(elementRepository.save(any(DocumentElement.class))).thenAnswer(call -> call.getArgument(0));
    }

    private static StructuredElement element(String type, int order, String text) {
        return new StructuredElement("e" + order, type, order, text, null, new StructuredBox(0.1, 0.2, 0.3, 0.4),
            0.9, null, null, null, null);
    }

    @Test
    void writesElementsInReadingOrderAndRenumbersFromZero() {
        var elements = List.of(element("paragraph", 5, "Hai"), element("title", 2, "Mot"));
        writer.write(pageId, new StructuredPage(1, 600, 800, "completed", null, elements), 120);

        ArgumentCaptor<DocumentElement> captor = ArgumentCaptor.forClass(DocumentElement.class);
        verify(elementRepository, org.mockito.Mockito.times(2)).save(captor.capture());
        assertEquals(ElementType.title, captor.getAllValues().get(0).getType());
        assertEquals(0, captor.getAllValues().get(0).getReadingOrder());
        assertEquals(1, captor.getAllValues().get(1).getReadingOrder());
        assertEquals("Hai", captor.getAllValues().get(1).getSpokenText());
        assertEquals(PageStatus.completed, page.getStatus());
        assertEquals("Mot\nHai", page.getExtractedText());
        assertEquals(120, page.getProcessingMs());
        verify(elementRepository).deleteByPageId(pageId);
    }

    @Test
    void savesFormulaTableFigureAndGeometryDetails() {
        var formula = new StructuredElement("f", "formula", 0, "x^2", "x bình phương", null, null, "x^2", null, null, null);
        var table = new StructuredElement("t", "table", 1, "Bảng", null, null, null, null,
            new StructuredTable(2, 2, List.of(List.of("a", "b"), List.of("1", "2")), "Bảng có 2 hàng"), null, null);
        var figure = new StructuredElement("g", "figure", 2, "Hình", null, null, null, null, null,
            new StructuredFigure("chart", "Biểu đồ cột"), null);
        var geometry = new StructuredElement("h", "geometry", 3, "Tam giác", null, null, null, null, null, null,
            new StructuredGeometry(List.of("tam giác"), List.of(), "Một tam giác"));
        writer.write(pageId, new StructuredPage(1, 1, 1, "completed", null, List.of(formula, table, figure, geometry)), 1);

        ArgumentCaptor<Formula> formulas = ArgumentCaptor.forClass(Formula.class);
        verify(formulaRepository).save(formulas.capture());
        assertEquals("x^2", formulas.getValue().getLatex());
        assertEquals("x bình phương", formulas.getValue().getSpokenText());

        ArgumentCaptor<DocumentTable> tables = ArgumentCaptor.forClass(DocumentTable.class);
        verify(tableRepository).save(tables.capture());
        assertEquals(2, tables.getValue().getRowCount());
        assertEquals(List.of("a", "b"), tables.getValue().getCells().get(0).get("cells"));

        ArgumentCaptor<Figure> figures = ArgumentCaptor.forClass(Figure.class);
        verify(figureRepository, org.mockito.Mockito.times(2)).save(figures.capture());
        assertEquals("chart", figures.getAllValues().get(0).getFigureKind());
        assertEquals("geometry", figures.getAllValues().get(1).getFigureKind());
    }

    @Test
    void failedPageStoresErrorAndWritesNoElements() {
        writer.write(pageId, StructuredPage.failed(1, "Chưa cài OCR"), 5);
        assertEquals(PageStatus.failed, page.getStatus());
        assertEquals("Chưa cài OCR", page.getErrorMessage());
        assertNull(page.getExtractedText());
        verify(elementRepository, never()).save(any());
    }

    @Test
    void unknownElementTypeFallsBackToParagraphAndConfidenceIsClamped() {
        var odd = new StructuredElement("x", "weird", 0, "t", null, null, 7.5, null, null, null, null);
        writer.write(pageId, new StructuredPage(1, 1, 1, "completed", null, List.of(odd)), 1);
        ArgumentCaptor<DocumentElement> captor = ArgumentCaptor.forClass(DocumentElement.class);
        verify(elementRepository).save(captor.capture());
        assertEquals(ElementType.paragraph, captor.getValue().getType());
        assertTrue(captor.getValue().getConfidence().doubleValue() <= 1.0);
    }
}
