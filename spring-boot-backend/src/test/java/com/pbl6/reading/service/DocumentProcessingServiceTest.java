package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pbl6.reading.dto.structured.PdfAnalysis;
import com.pbl6.reading.dto.structured.StructuredPage;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.integration.ai.AiServiceException;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.SystemLogRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.transaction.PlatformTransactionManager;

class DocumentProcessingServiceTest {
    @Test
    void resolvesDocumentStatusFromPageResults() {
        assertEquals(DocumentStatus.completed, DocumentProcessingService.resolveStatus(3, 0));
        assertEquals(DocumentStatus.partial, DocumentProcessingService.resolveStatus(2, 1));
        assertEquals(DocumentStatus.failed, DocumentProcessingService.resolveStatus(0, 2));
    }

    @Test
    void pdfWithOneFailingPageEndsPartialAndKeepsProcessing() {
        UUID documentId = UUID.randomUUID();
        UUID jobId = UUID.randomUUID();
        Document document = new Document();
        document.setSourceType(DocumentSource.pdf);
        document.setFileUrl("documents/x/original.pdf");
        ProcessingJob job = new ProcessingJob();
        job.setJobType("pdf_parse");

        DocumentRepository documents = mock(DocumentRepository.class);
        ProcessingJobRepository jobs = mock(ProcessingJobRepository.class);
        DocumentPageRepository pages = mock(DocumentPageRepository.class);
        when(documents.findById(documentId)).thenReturn(Optional.of(document));
        when(jobs.findById(jobId)).thenReturn(Optional.of(job));

        Map<Integer, DocumentPage> store = new HashMap<>();
        Map<UUID, Integer> numberById = new HashMap<>();
        when(pages.findByDocumentIdAndPageNumber(eq(documentId), anyInt()))
            .thenAnswer(call -> Optional.ofNullable(store.get(call.<Integer>getArgument(1))));
        when(pages.save(any(DocumentPage.class))).thenAnswer(call -> {
            DocumentPage page = call.getArgument(0);
            if (!store.containsKey(page.getPageNumber())) {
                store.put(page.getPageNumber(), page);
                UUID id = UUID.randomUUID();
                numberById.put(id, page.getPageNumber());
                org.springframework.test.util.ReflectionTestUtils.setField(page, "id", id);
            }
            return page;
        });

        AiClient ai = mock(AiClient.class);
        when(ai.analyzePdf(any())).thenReturn(new PdfAnalysis("text_layer", 2,
            List.of(new PdfAnalysis.PageInfo(1, true), new PdfAnalysis.PageInfo(2, true))));
        when(ai.processPdfPage(any(), eq(1))).thenReturn(new StructuredPage(1, 1, 1, "completed", null, List.of()));
        when(ai.processPdfPage(any(), eq(2))).thenThrow(new AiServiceException("AI sập"));

        StructuredDocumentWriter writer = mock(StructuredDocumentWriter.class);
        SystemLogRepository systemLogs = mock(SystemLogRepository.class);
        DocumentProcessingService service = new DocumentProcessingService(documents, pages, jobs, ai, writer,
            mock(PlatformTransactionManager.class), systemLogs, "../data");

        service.process(documentId, jobId);

        assertEquals(DocumentStatus.partial, document.getStatus());
        assertEquals(2, document.getPageCount());
        assertEquals("text_layer", document.getPdfKind());
        assertEquals(JobStatus.completed, job.getStatus());
        assertEquals(1, job.getAttemptCount());
        org.junit.jupiter.api.Assertions.assertNotNull(job.getRequestId());
        Mockito.verify(writer, Mockito.times(2)).write(any(UUID.class), any(StructuredPage.class), anyLong());
        // AI service luôn đọc PDF theo đường dẫn local cố định, không phụ thuộc fileUrl (có thể là URL Cloudinary)
        Mockito.verify(ai).analyzePdf("documents/" + documentId + "/original.pdf");
        org.mockito.ArgumentCaptor<com.pbl6.reading.entity.SystemLog> logs =
            org.mockito.ArgumentCaptor.forClass(com.pbl6.reading.entity.SystemLog.class);
        Mockito.verify(systemLogs).save(logs.capture());
        assertEquals("document_processing", logs.getValue().getEventType());
        assertEquals("warning", logs.getValue().getLevel());
        assertEquals(1, logs.getValue().getContext().get("pagesOk"));
        assertEquals(job.getRequestId(), logs.getValue().getContext().get("requestId"));
        assertEquals(1, logs.getValue().getContext().get("pagesFailed"));
    }

    @Test
    void analysisFailureMarksDocumentFailed() {
        UUID documentId = UUID.randomUUID();
        UUID jobId = UUID.randomUUID();
        Document document = new Document();
        document.setSourceType(DocumentSource.pdf);
        document.setFileUrl("documents/x/original.pdf");
        ProcessingJob job = new ProcessingJob();

        DocumentRepository documents = mock(DocumentRepository.class);
        ProcessingJobRepository jobs = mock(ProcessingJobRepository.class);
        when(documents.findById(documentId)).thenReturn(Optional.of(document));
        when(jobs.findById(jobId)).thenReturn(Optional.of(job));
        AiClient ai = mock(AiClient.class);
        when(ai.analyzePdf(any())).thenThrow(new AiServiceException("không kết nối"));

        DocumentProcessingService service = new DocumentProcessingService(documents,
            mock(DocumentPageRepository.class), jobs, ai, mock(StructuredDocumentWriter.class),
            mock(PlatformTransactionManager.class), mock(SystemLogRepository.class), "../data");
        service.process(documentId, jobId);

        assertEquals(DocumentStatus.failed, document.getStatus());
        assertEquals(JobStatus.failed, job.getStatus());
        assertEquals("không kết nối", job.getErrorMessage());
    }
}
