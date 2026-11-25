package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.exception.InvalidUploadException;
import com.pbl6.reading.integration.storage.FileStorage;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mock.web.MockMultipartFile;

/** Camera-mode chạy trên điện thoại: Backend chỉ nhận PDF và từ chối mọi ảnh chụp. */
class DocumentServiceUploadValidationTest {
    @TempDir Path tempDir;

    private final DocumentRepository documents = Mockito.mock(DocumentRepository.class);

    private DocumentService service() {
        return new DocumentService(documents, Mockito.mock(ProfileRepository.class),
            Mockito.mock(ProcessingJobRepository.class), Mockito.mock(FileStorage.class), tempDir.toString(),
            Mockito.mock(ApplicationEventPublisher.class));
    }

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10};

    @Test
    void rejectsCameraSource() {
        var file = new MockMultipartFile("file", "trang.jpg", "image/jpeg", JPEG);
        assertThrows(InvalidUploadException.class, () -> service().upload(UUID.randomUUID(), file, DocumentSource.camera));
        verify(documents, never()).saveAndFlush(any());
    }

    @Test
    void rejectsImageEvenWhenDeclaredAsPdf() {
        var file = new MockMultipartFile("file", "trang.jpg", "image/jpeg", JPEG);
        assertThrows(InvalidUploadException.class, () -> service().upload(UUID.randomUUID(), file, DocumentSource.pdf));
    }

    @Test
    void rejectsPdfWithWrongSignature() {
        var file = new MockMultipartFile("file", "a.pdf", "application/pdf", "not-a-pdf".getBytes());
        assertThrows(InvalidUploadException.class, () -> service().upload(UUID.randomUUID(), file, DocumentSource.pdf));
    }

    @Test
    void rejectsEmptyFile() {
        var file = new MockMultipartFile("file", "a.pdf", "application/pdf", new byte[0]);
        assertThrows(InvalidUploadException.class, () -> service().upload(UUID.randomUUID(), file, DocumentSource.pdf));
    }
}
