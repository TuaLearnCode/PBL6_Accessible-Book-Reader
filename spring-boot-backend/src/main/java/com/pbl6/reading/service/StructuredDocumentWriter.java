package com.pbl6.reading.service;

import com.pbl6.reading.dto.structured.StructuredElement;
import com.pbl6.reading.dto.structured.StructuredGeometry;
import com.pbl6.reading.dto.structured.StructuredPage;
import com.pbl6.reading.entity.DocumentElement;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.DocumentTable;
import com.pbl6.reading.entity.Figure;
import com.pbl6.reading.entity.Formula;
import com.pbl6.reading.entity.enums.ElementType;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentTableRepository;
import com.pbl6.reading.repository.FigureRepository;
import com.pbl6.reading.repository.FormulaRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Ghi Structured Document của một trang vào DB (page, elements, formula, figure, table). */
@Component
@Profile("connected")
public class StructuredDocumentWriter {
    private final DocumentPageRepository pageRepository;
    private final DocumentElementRepository elementRepository;
    private final FormulaRepository formulaRepository;
    private final FigureRepository figureRepository;
    private final DocumentTableRepository tableRepository;

    public StructuredDocumentWriter(DocumentPageRepository pageRepository, DocumentElementRepository elementRepository,
            FormulaRepository formulaRepository, FigureRepository figureRepository,
            DocumentTableRepository tableRepository) {
        this.pageRepository = pageRepository;
        this.elementRepository = elementRepository;
        this.formulaRepository = formulaRepository;
        this.figureRepository = figureRepository;
        this.tableRepository = tableRepository;
    }

    @Transactional
    public void write(UUID pageId, StructuredPage source, long processingMs) {
        // Xoá trước khi load: deleteByPageId clear persistence context nên không được giữ entity đã load.
        elementRepository.deleteByPageId(pageId);
        DocumentPage page = pageRepository.findById(pageId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy trang tài liệu"));
        page.setProcessingMs((int) Math.min(Integer.MAX_VALUE, Math.max(0, processingMs)));

        if (source.failed()) {
            page.setStatus(PageStatus.failed);
            page.setErrorMessage(truncate(source.error()));
            page.setExtractedText(null);
            page.setStructuredContent(new HashMap<>());
            pageRepository.save(page);
            return;
        }

        List<StructuredElement> elements = source.elements() == null ? List.of() : source.elements();
        // Đánh lại readingOrder liên tục từ 0 để thoả unique(page_id, reading_order) kể cả khi AI trả trùng/thiếu.
        List<StructuredElement> ordered = elements.stream()
            .sorted(Comparator.comparingInt(StructuredElement::readingOrder)).toList();
        List<String> texts = new ArrayList<>();
        int order = 0;
        for (StructuredElement item : ordered) {
            DocumentElement element = new DocumentElement();
            element.setPage(page);
            element.setType(toType(item.type()));
            element.setReadingOrder(order++);
            element.setTextContent(item.text());
            element.setSpokenText(item.spokenText() != null ? item.spokenText() : item.text());
            if (item.boundingBox() != null) {
                Map<String, Object> box = new HashMap<>();
                box.put("x", item.boundingBox().x());
                box.put("y", item.boundingBox().y());
                box.put("w", item.boundingBox().w());
                box.put("h", item.boundingBox().h());
                element.setBoundingBox(box);
            }
            if (item.confidence() != null) {
                double clamped = Math.max(0, Math.min(1, item.confidence()));
                element.setConfidence(BigDecimal.valueOf(clamped).setScale(4, RoundingMode.HALF_UP));
            }
            Map<String, Object> extra = new HashMap<>();
            if (item.elementId() != null) {
                extra.put("aiElementId", item.elementId());
            }
            if (item.geometry() != null) {
                extra.put("geometry", geometryMap(item.geometry()));
            }
            element.setExtraData(extra);
            element = elementRepository.save(element);
            saveDetails(element, item);
            String text = element.getSpokenText() != null ? element.getSpokenText() : element.getTextContent();
            if (text != null && !text.isBlank()) {
                texts.add(text);
            }
        }

        Map<String, Object> content = new HashMap<>();
        content.put("width", source.width());
        content.put("height", source.height());
        content.put("elementCount", ordered.size());
        page.setStructuredContent(content);
        page.setExtractedText(texts.isEmpty() ? null : String.join("\n", texts));
        page.setStatus(PageStatus.completed);
        page.setErrorMessage(null);
        pageRepository.save(page);
    }

    private void saveDetails(DocumentElement element, StructuredElement item) {
        switch (element.getType()) {
            case formula -> {
                Formula formula = new Formula();
                formula.setElement(element);
                formula.setLatex(item.latex());
                formula.setSpokenText(element.getSpokenText());
                formulaRepository.save(formula);
            }
            case table -> {
                if (item.table() != null) {
                    DocumentTable table = new DocumentTable();
                    table.setElement(element);
                    table.setRowCount(item.table().rows());
                    table.setColumnCount(item.table().cols());
                    List<List<String>> rows = item.table().cells() == null ? List.of() : item.table().cells();
                    table.setCells(rows.stream()
                        .map(row -> Map.<String, Object>of("cells", row))
                        .collect(Collectors.toList()));
                    table.setDescription(item.table().summary());
                    tableRepository.save(table);
                }
            }
            case figure, geometry -> {
                Figure figure = new Figure();
                figure.setElement(element);
                if (item.figure() != null) {
                    figure.setDescription(item.figure().description());
                    figure.setFigureKind(item.figure().kind());
                } else if (item.geometry() != null) {
                    figure.setDescription(item.geometry().description());
                }
                if (figure.getFigureKind() == null) {
                    figure.setFigureKind(element.getType() == ElementType.geometry ? "geometry" : "image");
                }
                figureRepository.save(figure);
            }
            default -> {
            }
        }
    }

    private static Map<String, Object> geometryMap(StructuredGeometry geometry) {
        Map<String, Object> map = new HashMap<>();
        map.put("shapes", geometry.shapes() == null ? List.of() : geometry.shapes());
        map.put("relations", geometry.relations() == null ? List.of() : geometry.relations());
        map.put("description", geometry.description());
        return map;
    }

    private static ElementType toType(String value) {
        try {
            return ElementType.valueOf(value);
        } catch (IllegalArgumentException | NullPointerException exception) {
            return ElementType.paragraph;
        }
    }

    private static String truncate(String message) {
        if (message == null) {
            return null;
        }
        return message.length() > 500 ? message.substring(0, 500) : message;
    }
}
