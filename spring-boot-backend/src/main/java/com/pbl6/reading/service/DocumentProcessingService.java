package com.pbl6.reading.service;

import com.pbl6.reading.dto.structured.PdfAnalysis;
import com.pbl6.reading.dto.structured.StructuredPage;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.SystemLog;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.integration.storage.CloudinaryUrls;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.SystemLogRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Xử lý bất đồng bộ tài liệu PDF đã upload: gọi AI service từng trang và ghi Structured Document vào DB.
 * Tài liệu ảnh chụp (camera-mode) không đi qua đây: app Android tự nhận dạng và lưu trên máy.
 * Lỗi một trang không làm hỏng cả tài liệu (trạng thái partial).
 */
@Service
@Profile("connected")
public class DocumentProcessingService {
    private static final Logger log = LoggerFactory.getLogger(DocumentProcessingService.class);

    private record Source(DocumentSource sourceType, String fileUrl) {
    }

    /** Đường dẫn PDF cục bộ (tương đối STORAGE_ROOT), cố định theo id vì fileUrl có thể là URL Cloudinary. */
    static String localPdfPath(UUID documentId) {
        return "documents/" + documentId + "/original.pdf";
    }

    private final DocumentRepository documentRepository;
    private final DocumentPageRepository pageRepository;
    private final ProcessingJobRepository jobRepository;
    private final AiClient aiClient;
    private final StructuredDocumentWriter writer;
    private final SystemLogRepository systemLogRepository;
    private final TransactionTemplate tx;
    private final Path storageRoot;

    public DocumentProcessingService(DocumentRepository documentRepository, DocumentPageRepository pageRepository,
            ProcessingJobRepository jobRepository, AiClient aiClient, StructuredDocumentWriter writer,
            PlatformTransactionManager transactionManager, SystemLogRepository systemLogRepository,
            @Value("${app.storage.root}") String storageRoot) {
        this.documentRepository = documentRepository;
        this.pageRepository = pageRepository;
        this.jobRepository = jobRepository;
        this.aiClient = aiClient;
        this.writer = writer;
        this.systemLogRepository = systemLogRepository;
        this.tx = new TransactionTemplate(transactionManager);
        this.storageRoot = Path.of(storageRoot).toAbsolutePath().normalize();
    }

    @Async("documentProcessingExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onUploaded(DocumentUploadedEvent event) {
        process(event.documentId(), event.jobId());
    }

    public void process(UUID documentId, UUID jobId) {
        long started = System.nanoTime();
        int ok = 0;
        int failed = 0;
        try {
            Source source = tx.execute(status -> begin(documentId, jobId));
            if (source.sourceType() != DocumentSource.pdf) {
                // Camera-mode (phát hiện trang, OCR) chạy hoàn toàn trên điện thoại; máy chủ chỉ xử lý PDF.
                throw new IllegalStateException("Tài liệu ảnh chụp được xử lý trên điện thoại, máy chủ không xử lý");
            }
            PdfAnalysis analysis = aiClient.analyzePdf(localPdfPath(documentId));
            tx.executeWithoutResult(status -> preparePages(documentId, analysis));
            int pageCount = analysis.pageCount();
            for (int number = 1; number <= pageCount; number++) {
                if (processPage(documentId, number)) {
                    ok++;
                } else {
                    failed++;
                }
            }
            finish(documentId, jobId, ok, failed, started, null);
        } catch (RuntimeException exception) {
            log.error("Xử lý tài liệu {} thất bại", documentId, exception);
            finish(documentId, jobId, ok, failed + 1, started, exception.getMessage());
        }
    }

    private Source begin(UUID documentId, UUID jobId) {
        Document document = documentRepository.findById(documentId).orElseThrow();
        document.setStatus(DocumentStatus.processing);
        document.setErrorMessage(null);
        documentRepository.save(document);
        ProcessingJob job = jobRepository.findById(jobId).orElseThrow();
        job.setStatus(JobStatus.running);
        job.setAttemptCount(job.getAttemptCount() + 1);
        job.setRequestId(UUID.randomUUID().toString());
        job.setErrorMessage(null);
        jobRepository.save(job);
        return new Source(document.getSourceType(), document.getFileUrl());
    }

    private void preparePages(UUID documentId, PdfAnalysis analysis) {
        Document document = documentRepository.findById(documentId).orElseThrow();
        document.setPdfKind(analysis.pdfKind());
        document.setPageCount(analysis.pageCount());
        documentRepository.save(document);
        for (int number = 1; number <= analysis.pageCount(); number++) {
            if (pageRepository.findByDocumentIdAndPageNumber(documentId, number).isEmpty()) {
                DocumentPage page = new DocumentPage();
                page.setDocument(document);
                page.setPageNumber(number);
                // Ảnh trang PDF do Cloudinary render từ bản PDF đã tải lên (nếu có).
                CloudinaryUrls.pdfPageImage(document.getFileUrl(), number).ifPresent(page::setImageUrl);
                pageRepository.save(page);
            }
        }
    }

    private boolean processPage(UUID documentId, int number) {
        UUID pageId = tx.execute(status -> {
            DocumentPage page = pageRepository.findByDocumentIdAndPageNumber(documentId, number).orElseThrow();
            page.setStatus(PageStatus.processing);
            return pageRepository.save(page).getId();
        });
        long started = System.nanoTime();
        StructuredPage result;
        try {
            result = aiClient.processPdfPage(localPdfPath(documentId), number);
        } catch (RuntimeException exception) {
            log.warn("Trang {} của tài liệu {} lỗi: {}", number, documentId, exception.getMessage());
            result = StructuredPage.failed(number, exception.getMessage());
        }
        writer.write(pageId, result, (System.nanoTime() - started) / 1_000_000);
        return !result.failed();
    }

    private void finish(UUID documentId, UUID jobId, int ok, int failed, long startedNanos, String error) {
        long elapsedMs = (System.nanoTime() - startedNanos) / 1_000_000;
        DocumentStatus status = resolveStatus(ok, failed);
        try {
            tx.executeWithoutResult(s -> {
                documentRepository.findById(documentId).ifPresent(document -> {
                    document.setStatus(status);
                    document.setErrorMessage(truncate(error));
                    documentRepository.save(document);
                });
                String requestId = jobRepository.findById(jobId).map(ProcessingJob::getRequestId).orElse(null);
                systemLogRepository.save(processingLog(documentId, jobId, requestId, status, ok, failed, elapsedMs, error));
                jobRepository.findById(jobId).ifPresent(job -> {
                    job.setStatus(status == DocumentStatus.failed ? JobStatus.failed : JobStatus.completed);
                    job.setDurationMs((int) Math.min(Integer.MAX_VALUE, elapsedMs));
                    job.setFinishedAt(Instant.now());
                    job.setErrorMessage(truncate(error));
                    jobRepository.save(job);
                });
            });
        } catch (RuntimeException exception) {
            log.error("Không cập nhật được trạng thái tài liệu {}", documentId, exception);
        }
    }

    private SystemLog processingLog(UUID documentId, UUID jobId, String requestId, DocumentStatus status, int ok,
            int failed, long elapsedMs, String error) {
        SystemLog entry = new SystemLog();
        entry.setLevel(status == DocumentStatus.completed ? "info" : status == DocumentStatus.partial ? "warning" : "error");
        entry.setEventType("document_processing");
        entry.setMessage("Xử lý tài liệu " + status.name() + ": " + ok + " trang đạt, " + failed + " trang lỗi");
        documentRepository.findById(documentId).ifPresent(document -> entry.setActorUser(document.getOwner()));
        Map<String, Object> context = new HashMap<>();
        context.put("documentId", documentId.toString());
        context.put("jobId", jobId.toString());
        if (requestId != null) {
            context.put("requestId", requestId);
        }
        context.put("pagesOk", ok);
        context.put("pagesFailed", failed);
        context.put("durationMs", elapsedMs);
        if (error != null) {
            context.put("error", truncate(error));
        }
        entry.setContext(context);
        return entry;
    }

    static DocumentStatus resolveStatus(int ok, int failed) {
        if (failed == 0) {
            return DocumentStatus.completed;
        }
        return ok == 0 ? DocumentStatus.failed : DocumentStatus.partial;
    }

    private static String truncate(String message) {
        if (message == null) {
            return null;
        }
        return message.length() > 500 ? message.substring(0, 500) : message;
    }
}
