package com.pbl6.reading.service;

import com.pbl6.reading.dto.DocumentResponse;
import com.pbl6.reading.dto.UploadResponse;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.integration.storage.FileStorage;
import com.pbl6.reading.integration.storage.StorageException;
import com.pbl6.reading.integration.storage.StoredFile;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.exception.InvalidUploadException;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.FileSystemUtils;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("connected")
public class DocumentService {
    private static final Logger log = LoggerFactory.getLogger(DocumentService.class);
    private static final String PDF_MIME = "application/pdf";

    private final DocumentRepository documentRepository;
    private final ProfileRepository profileRepository;
    private final ProcessingJobRepository jobRepository;
    private final FileStorage fileStorage;
    private final Path storageRoot;
    private final ApplicationEventPublisher eventPublisher;

    public DocumentService(DocumentRepository documentRepository, ProfileRepository profileRepository,
            ProcessingJobRepository jobRepository, FileStorage fileStorage, @Value("${app.storage.root}") String storageRoot,
            ApplicationEventPublisher eventPublisher) {
        this.documentRepository = documentRepository;
        this.profileRepository = profileRepository;
        this.jobRepository = jobRepository;
        this.fileStorage = fileStorage;
        this.storageRoot = Path.of(storageRoot).toAbsolutePath().normalize();
        this.eventPublisher = eventPublisher;
    }

    /**
     * Backend chỉ nhận PDF. Ảnh chụp (camera-mode) được phát hiện trang, OCR và lưu ngay trên điện thoại,
     * không còn được tải lên.
     */
    private void validate(MultipartFile file, DocumentSource sourceType) {
        if (sourceType != DocumentSource.pdf) {
            throw new InvalidUploadException("Ảnh chụp được xử lý ngay trên điện thoại; máy chủ chỉ nhận tệp PDF");
        }
        if (file == null || file.isEmpty()) {
            throw new InvalidUploadException("Tệp tải lên đang trống");
        }
        String mimeType = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        if (!PDF_MIME.equals(mimeType)) {
            throw new InvalidUploadException("Chỉ hỗ trợ tệp PDF");
        }
        verifyPdfSignature(file);
    }

    @Transactional
    public UploadResponse upload(UUID ownerId, MultipartFile file, DocumentSource sourceType) {
        validate(file, sourceType);

        String mimeType = PDF_MIME;
        String extension = "pdf";

        Document document = new Document();
        document.setOwner(profileRepository.getReferenceById(ownerId));
        document.setTitle(buildTitle(file.getOriginalFilename()));
        document.setSourceType(sourceType);
        document.setOriginalFileName(sanitizeName(file.getOriginalFilename()));
        document.setMimeType(mimeType);
        document = documentRepository.saveAndFlush(document);

        Path directory = storageRoot.resolve("documents").resolve(document.getId().toString()).normalize();
        Path target = directory.resolve("original." + extension);
        if (!target.startsWith(storageRoot)) {
            throw new InvalidUploadException("Đường dẫn lưu tệp không hợp lệ");
        }
        try {
            Files.createDirectories(directory);
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException exception) {
            FileSystemUtils.deleteRecursively(directory.toFile());
            throw new UncheckedIOException("Không thể lưu tệp tải lên", exception);
        }
        // Bản local luôn được giữ vì AI service đọc PDF từ STORAGE_ROOT; Cloudinary lưu bản sao và ảnh từng trang.
        document.setFileUrl(storageRoot.relativize(target).toString().replace('\\', '/'));
        try {
            StoredFile stored = fileStorage.upload(Files.readAllBytes(target), document.getId() + "-pdf");
            document.setFileUrl(stored.url());
            document.setCloudinaryPublicId(stored.publicId());
        } catch (StorageException | IOException exception) {
            log.warn("Không lưu được PDF {} lên Cloudinary, dùng bản local: {}", document.getId(),
                exception.getMessage());
        }
        document = documentRepository.save(document);

        ProcessingJob job = new ProcessingJob();
        job.setDocument(document);
        job.setJobType("pdf_parse");
        job = jobRepository.save(job);
        eventPublisher.publishEvent(new DocumentUploadedEvent(document.getId(), job.getId()));
        return new UploadResponse(document.getId(), null, job.getId(), document.getStatus());
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listByOwner(UUID ownerId) {
        return documentRepository.findByOwnerIdOrderByCreatedAtDesc(ownerId).stream()
            .map(this::toResponse)
            .toList();
    }

    private void verifyPdfSignature(MultipartFile file) {
        byte[] head = new byte[4];
        int read;
        try (InputStream in = file.getInputStream()) {
            read = in.readNBytes(head, 0, head.length);
        } catch (IOException exception) {
            throw new InvalidUploadException("Không đọc được tệp tải lên");
        }
        boolean valid = read >= 4 && head[0] == '%' && head[1] == 'P' && head[2] == 'D' && head[3] == 'F';
        if (!valid) {
            throw new InvalidUploadException("Nội dung tệp không khớp với định dạng khai báo");
        }
    }

    private String sanitizeName(String name) {
        if (name == null || name.isBlank()) {
            return null;
        }
        String base = name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1).trim();
        return base.length() > 200 ? base.substring(0, 200) : base;
    }

    private String buildTitle(String originalName) {
        String name = sanitizeName(originalName);
        if (name == null || name.isEmpty()) {
            return "Tài liệu chưa đặt tên";
        }
        int dot = name.lastIndexOf('.');
        String title = dot > 0 ? name.substring(0, dot) : name;
        return title.isBlank() ? "Tài liệu chưa đặt tên" : title;
    }

    private DocumentResponse toResponse(Document document) {
        return new DocumentResponse(document.getId(), document.getTitle(), document.getSourceType(),
            document.getOriginalFileName(), document.getMimeType(), document.getStatus(), document.getCreatedAt());
    }
}
