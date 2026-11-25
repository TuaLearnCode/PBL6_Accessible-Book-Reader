package com.pbl6.reading.service;

import com.pbl6.reading.dto.DocumentDetailResponse;
import com.pbl6.reading.dto.ElementResponse;
import com.pbl6.reading.dto.JobResponse;
import com.pbl6.reading.dto.PageContentResponse;
import com.pbl6.reading.dto.PageSummaryResponse;
import com.pbl6.reading.dto.SummaryResponse;
import com.pbl6.reading.dto.structured.StructuredBox;
import com.pbl6.reading.dto.structured.StructuredElement;
import com.pbl6.reading.dto.structured.StructuredFigure;
import com.pbl6.reading.dto.structured.StructuredGeometry;
import com.pbl6.reading.dto.structured.StructuredTable;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.DocumentElement;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.DocumentTable;
import com.pbl6.reading.entity.Figure;
import com.pbl6.reading.entity.Formula;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.DocumentTableRepository;
import com.pbl6.reading.repository.FigureRepository;
import com.pbl6.reading.repository.FormulaRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** Đọc Structured Document đã lưu để phục vụ Reading Controller trên Android. Luôn kiểm tra quyền sở hữu. */
@Service
@Profile("connected")
public class DocumentContentService {
    private final DocumentRepository documentRepository;
    private final DocumentPageRepository pageRepository;
    private final DocumentElementRepository elementRepository;
    private final FormulaRepository formulaRepository;
    private final FigureRepository figureRepository;
    private final DocumentTableRepository tableRepository;
    private final ProcessingJobRepository jobRepository;
    private final AiClient aiClient;
    private final TransactionTemplate tx;

    public DocumentContentService(DocumentRepository documentRepository, DocumentPageRepository pageRepository,
            DocumentElementRepository elementRepository, FormulaRepository formulaRepository,
            FigureRepository figureRepository, DocumentTableRepository tableRepository,
            ProcessingJobRepository jobRepository, AiClient aiClient, PlatformTransactionManager transactionManager) {
        this.documentRepository = documentRepository;
        this.pageRepository = pageRepository;
        this.elementRepository = elementRepository;
        this.formulaRepository = formulaRepository;
        this.figureRepository = figureRepository;
        this.tableRepository = tableRepository;
        this.jobRepository = jobRepository;
        this.aiClient = aiClient;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Transactional(readOnly = true)
    public DocumentDetailResponse getDocument(UUID ownerId, UUID documentId) {
        Document document = ownedDocument(ownerId, documentId);
        List<PageSummaryResponse> pages = pageRepository.findByDocumentIdOrderByPageNumber(documentId).stream()
            .map(page -> new PageSummaryResponse(page.getId(), page.getPageNumber(), page.getStatus(),
                page.getErrorMessage()))
            .toList();
        return new DocumentDetailResponse(document.getId(), document.getTitle(), document.getSourceType(),
            document.getStatus(), document.getPageCount(), document.getPdfKind(), document.getErrorMessage(),
            document.getCreatedAt(), pages);
    }

    @Transactional(readOnly = true)
    public PageContentResponse getPage(UUID ownerId, UUID documentId, int pageNumber) {
        ownedDocument(ownerId, documentId);
        DocumentPage page = page(documentId, pageNumber);
        Object summary = page.getStructuredContent() == null ? null : page.getStructuredContent().get("summary");
        return new PageContentResponse(page.getId(), page.getPageNumber(), page.getStatus().name(),
            page.getErrorMessage(), summary == null ? null : summary.toString(), elements(page.getId()));
    }

    @Transactional(readOnly = true)
    public JobResponse getJob(UUID ownerId, UUID jobId) {
        ProcessingJob job = jobRepository.findByIdAndDocumentOwnerId(jobId, ownerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tác vụ xử lý"));
        Document document = job.getDocument();
        return new JobResponse(job.getId(), document.getId(), job.getJobType(), job.getStatus(),
            job.getErrorMessage(), document.getStatus(), document.getPageCount(),
            pageRepository.countByDocumentIdAndStatus(document.getId(), PageStatus.completed),
            pageRepository.countByDocumentIdAndStatus(document.getId(), PageStatus.failed));
    }

    /** Tóm tắt trang: gọi AI một lần rồi lưu cache trong structured_content.summary. */
    public SummaryResponse summarizePage(UUID ownerId, UUID documentId, int pageNumber) {
        PageContentResponse content = tx.execute(status -> getPage(ownerId, documentId, pageNumber));
        if (content.summary() != null && !content.summary().isBlank()) {
            return new SummaryResponse(content.summary());
        }
        if (content.elements().isEmpty()) {
            return new SummaryResponse("Trang này chưa có nội dung để tóm tắt.");
        }
        String summary = aiClient.summarize(content.elements().stream().map(DocumentContentService::toStructured).toList());
        tx.executeWithoutResult(status -> {
            DocumentPage page = pageRepository.findById(content.pageId()).orElseThrow();
            Map<String, Object> structured = new HashMap<>(page.getStructuredContent());
            structured.put("summary", summary);
            page.setStructuredContent(structured);
            pageRepository.save(page);
        });
        return new SummaryResponse(summary);
    }

    private Document ownedDocument(UUID ownerId, UUID documentId) {
        return documentRepository.findByIdAndOwnerId(documentId, ownerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài liệu"));
    }

    private DocumentPage page(UUID documentId, int pageNumber) {
        return pageRepository.findByDocumentIdAndPageNumber(documentId, pageNumber)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy trang tài liệu"));
    }

    private List<ElementResponse> elements(UUID pageId) {
        List<DocumentElement> elements = elementRepository.findByPageIdOrderByReadingOrder(pageId);
        List<UUID> ids = elements.stream().map(DocumentElement::getId).toList();
        Map<UUID, Formula> formulas = formulaRepository.findAllById(ids).stream()
            .collect(Collectors.toMap(Formula::getElementId, Function.identity()));
        Map<UUID, Figure> figures = figureRepository.findAllById(ids).stream()
            .collect(Collectors.toMap(Figure::getElementId, Function.identity()));
        Map<UUID, DocumentTable> tables = tableRepository.findAllById(ids).stream()
            .collect(Collectors.toMap(DocumentTable::getElementId, Function.identity()));
        return elements.stream().map(element -> toResponse(element, formulas.get(element.getId()),
            figures.get(element.getId()), tables.get(element.getId()))).toList();
    }

    static ElementResponse toResponse(DocumentElement element, Formula formula, Figure figure, DocumentTable table) {
        StructuredTable structuredTable = table == null ? null : new StructuredTable(
            table.getRowCount() == null ? 0 : table.getRowCount(),
            table.getColumnCount() == null ? 0 : table.getColumnCount(),
            rows(table.getCells()), table.getDescription());
        StructuredFigure structuredFigure = figure == null ? null
            : new StructuredFigure(figure.getFigureKind(), figure.getDescription());
        return new ElementResponse(element.getId(), element.getType().name(), element.getReadingOrder(),
            element.getTextContent(), element.getSpokenText(), box(element.getBoundingBox()),
            element.getConfidence() == null ? null : element.getConfidence().doubleValue(),
            formula == null ? null : formula.getLatex(), structuredTable, structuredFigure,
            geometry(element.getExtraData()));
    }

    static StructuredElement toStructured(ElementResponse element) {
        return new StructuredElement(element.id().toString(), element.type(), element.readingOrder(),
            element.text(), element.spokenText(), element.boundingBox(), element.confidence(), element.latex(),
            element.table(), element.figure(), element.geometry());
    }

    private static StructuredBox box(Map<String, Object> map) {
        if (map == null) {
            return null;
        }
        return new StructuredBox(number(map.get("x")), number(map.get("y")), number(map.get("w")),
            number(map.get("h")));
    }

    private static double number(Object value) {
        return value instanceof Number number ? number.doubleValue() : 0;
    }

    @SuppressWarnings("unchecked")
    private static List<List<String>> rows(List<Map<String, Object>> cells) {
        if (cells == null) {
            return List.of();
        }
        return cells.stream()
            .map(row -> row.get("cells") instanceof List<?> list ? (List<String>) list : List.<String>of())
            .toList();
    }

    @SuppressWarnings("unchecked")
    private static StructuredGeometry geometry(Map<String, Object> extra) {
        if (extra == null || !(extra.get("geometry") instanceof Map<?, ?> raw)) {
            return null;
        }
        Map<String, Object> map = (Map<String, Object>) raw;
        return new StructuredGeometry(
            map.get("shapes") instanceof List<?> shapes ? (List<String>) shapes : List.of(),
            map.get("relations") instanceof List<?> relations ? (List<String>) relations : List.of(),
            map.get("description") == null ? null : map.get("description").toString());
    }
}
