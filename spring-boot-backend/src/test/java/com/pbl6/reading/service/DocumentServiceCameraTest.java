package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertThrows;

import com.pbl6.reading.exception.InvalidUploadException;
import com.pbl6.reading.integration.storage.FileStorage;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.mock.web.MockMultipartFile;

class DocumentServiceCameraTest {
    @TempDir Path tempDir;

    private DocumentService service() {
        return new DocumentService(Mockito.mock(DocumentRepository.class), Mockito.mock(ProfileRepository.class),
            Mockito.mock(DocumentPageRepository.class), Mockito.mock(ProcessingJobRepository.class),
            Mockito.mock(FileStorage.class), tempDir.toString());
    }

    @Test
    void rejectsPdfOnCameraEndpoint() {
        var file = new MockMultipartFile("file", "a.pdf", "application/pdf", "%PDF-1.4".getBytes());
        assertThrows(InvalidUploadException.class, () -> service().uploadCamera(UUID.randomUUID(), file));
    }

    @Test
    void rejectsImageWithWrongSignature() {
        var file = new MockMultipartFile("file", "a.jpg", "image/jpeg", "not-a-jpeg".getBytes());
        assertThrows(InvalidUploadException.class, () -> service().uploadCamera(UUID.randomUUID(), file));
    }
}
