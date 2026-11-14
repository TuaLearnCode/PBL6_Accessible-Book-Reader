package com.pbl6.reading.service;

import com.pbl6.reading.dto.DocumentResponse;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.exception.InvalidUploadException;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProfileRepository;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.FileSystemUtils;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("connected")
public class DocumentService {
    private static final Map<String, String> EXTENSION_BY_MIME = Map.of(
        "image/jpeg", "jpg",
        "image/png", "png",
        "application/pdf", "pdf");

    private final DocumentRepository documentRepository;
    private final ProfileRepository profileRepository;
    private final Path storageRoot;

    public DocumentService(DocumentRepository documentRepository, ProfileRepository profileRepository,
            @Value("${app.storage.root}") String storageRoot) {
        this.documentRepository = documentRepository;
        this.profileRepository = profileRepository;
        this.storageRoot = Path.of(storageRoot).toAbsolutePath().normalize();
    }

    @Transactional
    public DocumentResponse upload(UUID ownerId, MultipartFile file, DocumentSource sourceType) {
        if (file == null || file.isEmpty()) {
            throw new InvalidUploadException("Tệp tải lên đang trống");
        }
        String mimeType = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String extension = EXTENSION_BY_MIME.get(mimeType);
        if (extension == null) {
            throw new InvalidUploadException("Chỉ hỗ trợ ảnh JPEG, PNG hoặc tệp PDF");
        }
        boolean isPdf = "pdf".equals(extension);
        if (isPdf && sourceType != DocumentSource.pdf) {
            throw new InvalidUploadException("Tệp PDF phải có nguồn là pdf");
        }
        if (!isPdf && sourceType != DocumentSource.camera) {
            throw new InvalidUploadException("Ảnh phải có nguồn là camera");
        }
        verifySignature(file, extension);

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
        document.setFileUrl(storageRoot.relativize(target).toString().replace('\\', '/'));
        return toResponse(documentRepository.save(document));
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listByOwner(UUID ownerId) {
        return documentRepository.findByOwnerIdOrderByCreatedAtDesc(ownerId).stream()
            .map(this::toResponse)
            .toList();
    }

    private void verifySignature(MultipartFile file, String extension) {
        byte[] head = new byte[8];
        int read;
        try (InputStream in = file.getInputStream()) {
            read = in.readNBytes(head, 0, head.length);
        } catch (IOException exception) {
            throw new InvalidUploadException("Không đọc được tệp tải lên");
        }
        boolean valid = switch (extension) {
            case "pdf" -> read >= 4 && head[0] == '%' && head[1] == 'P' && head[2] == 'D' && head[3] == 'F';
            case "jpg" -> read >= 3 && (head[0] & 0xFF) == 0xFF && (head[1] & 0xFF) == 0xD8 && (head[2] & 0xFF) == 0xFF;
            case "png" -> read >= 8 && (head[0] & 0xFF) == 0x89 && head[1] == 'P' && head[2] == 'N' && head[3] == 'G';
            default -> false;
        };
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
