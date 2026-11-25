package com.pbl6.reading.service;

import com.pbl6.reading.dto.AdminDocumentDetailResponse;
import com.pbl6.reading.dto.AdminDocumentResponse;
import com.pbl6.reading.dto.AdminJobResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.PageSummaryResponse;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.integration.storage.FileStorage;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.FileSystemUtils;

/** Admin: xem tài liệu và trạng thái xử lý, xóa dữ liệu không còn cần thiết. */
@Service
@Profile("connected")
public class AdminDocumentService {
    private static final Logger log = LoggerFactory.getLogger(AdminDocumentService.class);
    /** Tài liệu "đang xử lý" lâu hơn mức này được coi là bị treo và cho phép xóa. */
    static final Duration STALE_AFTER = Duration.ofMinutes(30);
    private static final Set<DocumentStatus> IN_PROGRESS = Set.of(DocumentStatus.uploaded, DocumentStatus.processing);

    private final DocumentRepository documentRepository;
    private final DocumentPageRepository pageRepository;
    private final ProcessingJobRepository jobRepository;
    private final FileStorage fileStorage;
    private final SystemLogWriter logWriter;
    private final Path storageRoot;

    public AdminDocumentService(DocumentRepository documentRepository, DocumentPageRepository pageRepository,
            ProcessingJobRepository jobRepository, FileStorage fileStorage, SystemLogWriter logWriter,
            @Value("${app.storage.root}") String storageRoot) {
        this.documentRepository = documentRepository;
        this.pageRepository = pageRepository;
        this.jobRepository = jobRepository;
        this.fileStorage = fileStorage;
        this.logWriter = logWriter;
        this.storageRoot = Path.of(storageRoot).toAbsolutePath().normalize();
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminDocumentResponse> list(int page, int size, DocumentStatus status, UUID ownerId,
            String query) {
        return PageResponse.from(documentRepository
            .findAll(AdminSpecs.documents(status, ownerId, query),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")))
            .map(AdminDocumentResponse::from));
    }

    @Transactional(readOnly = true)
    public AdminDocumentDetailResponse get(UUID documentId) {
        Document document = find(documentId);
        List<PageSummaryResponse> pages = pageRepository.findByDocumentIdOrderByPageNumber(documentId).stream()
            .map(page -> new PageSummaryResponse(page.getId(), page.getPageNumber(), page.getStatus(),
                page.getErrorMessage()))
            .toList();
        List<AdminJobResponse> jobs = jobRepository.findByDocumentIdOrderByCreatedAtDesc(documentId).stream()
            .map(AdminJobResponse::from).toList();
        return new AdminDocumentDetailResponse(AdminDocumentResponse.from(document), pages, jobs);
    }

    /**
     * Xóa tài liệu: dữ liệu trong DB (trang, phần tử, công thức, hình, bảng, phiên đọc, job) bị xóa theo
     * ON DELETE CASCADE; file gốc trên Cloudinary và thư mục local bị xóa sau khi giao dịch commit.
     */
    @Transactional
    public void delete(UUID adminId, UUID documentId) {
        Document document = find(documentId);
        if (IN_PROGRESS.contains(document.getStatus()) && document.getUpdatedAt() != null
                && document.getUpdatedAt().isAfter(Instant.now().minus(STALE_AFTER))) {
            throw new ConflictException("Tài liệu đang được xử lý, hãy thử lại khi xử lý xong");
        }
        String publicId = document.getCloudinaryPublicId();
        Map<String, Object> context = new HashMap<>();
        context.put("documentId", documentId.toString());
        context.put("title", document.getTitle());
        context.put("ownerId", document.getOwner().getId().toString());
        context.put("status", document.getStatus().name());
        logWriter.log(SystemLogWriter.WARNING, "admin_document_deleted",
            "Xóa tài liệu \"" + document.getTitle() + "\"", adminId, context);

        documentRepository.delete(document);
        documentRepository.flush();
        afterCommit(() -> removeFiles(documentId, publicId));
    }

    private void removeFiles(UUID documentId, String publicId) {
        if (publicId != null && !publicId.isBlank()) {
            fileStorage.delete(publicId); // tự ghi cảnh báo nếu lỗi, không ném
        }
        for (Path directory : List.of(
                storageRoot.resolve("documents").resolve(documentId.toString()),
                // Ảnh của tài liệu camera cũ (trước khi camera-mode chuyển hẳn sang điện thoại).
                storageRoot.resolve("documents").resolve("camera-mode").resolve(documentId.toString()))) {
            try {
                if (directory.normalize().startsWith(storageRoot) && Files.exists(directory)) {
                    FileSystemUtils.deleteRecursively(directory);
                }
            } catch (IOException | UncheckedIOException exception) {
                log.warn("Không xóa được thư mục {}: {}", directory, exception.getMessage());
            }
        }
    }

    private static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private Document find(UUID documentId) {
        return documentRepository.findById(documentId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài liệu"));
    }
}
