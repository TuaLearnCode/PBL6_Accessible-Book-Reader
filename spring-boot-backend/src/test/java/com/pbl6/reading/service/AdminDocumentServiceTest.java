package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.integration.storage.FileStorage;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;

class AdminDocumentServiceTest {
    @TempDir Path storage;

    private final UUID admin = UUID.randomUUID();
    private final UUID documentId = UUID.randomUUID();
    private DocumentRepository documents;
    private FileStorage fileStorage;
    private SystemLogWriter logWriter;
    private AdminDocumentService service;

    @BeforeEach
    void setUp() {
        documents = mock(DocumentRepository.class);
        fileStorage = mock(FileStorage.class);
        logWriter = mock(SystemLogWriter.class);
        service = new AdminDocumentService(documents, mock(DocumentPageRepository.class),
            mock(ProcessingJobRepository.class), fileStorage, logWriter, storage.toString());
    }

    private Document document(DocumentStatus status, Instant updatedAt) {
        Document document = new Document();
        ReflectionTestUtils.setField(document, "id", documentId);
        Profile owner = new Profile();
        owner.setId(UUID.randomUUID());
        document.setOwner(owner);
        document.setTitle("Bài giảng");
        document.setSourceType(DocumentSource.pdf);
        document.setStatus(status);
        document.setCloudinaryPublicId("pbl6/pages/" + documentId + "-pdf");
        ReflectionTestUtils.setField(document, "updatedAt", updatedAt);
        return document;
    }

    private Path createLocalFiles() throws IOException {
        Path dir = storage.resolve("documents").resolve(documentId.toString());
        Files.createDirectories(dir);
        Files.writeString(dir.resolve("original.pdf"), "%PDF");
        Path camera = storage.resolve("documents").resolve("camera-mode").resolve(documentId.toString());
        Files.createDirectories(camera);
        Files.writeString(camera.resolve("page-1.jpg"), "x");
        return dir;
    }

    @Test
    void deletesCompletedDocumentWithItsFilesAndLogsIt() throws IOException {
        Path dir = createLocalFiles();
        Document document = document(DocumentStatus.completed, Instant.now());
        when(documents.findById(documentId)).thenReturn(Optional.of(document));

        service.delete(admin, documentId);

        verify(documents).delete(document);
        verify(logWriter).log(eq("warning"), eq("admin_document_deleted"), anyString(), eq(admin), anyMap());
        verify(fileStorage).delete("pbl6/pages/" + documentId + "-pdf");
        assertFalse(Files.exists(dir));
        assertFalse(Files.exists(storage.resolve("documents").resolve("camera-mode").resolve(documentId.toString())));
        assertTrue(Files.exists(storage.resolve("documents")));
    }

    @Test
    void refusesToDeleteADocumentThatIsBeingProcessed() {
        when(documents.findById(documentId))
            .thenReturn(Optional.of(document(DocumentStatus.processing, Instant.now().minus(1, ChronoUnit.MINUTES))));

        assertThrows(ConflictException.class, () -> service.delete(admin, documentId));

        verify(documents, never()).delete(any(Document.class));
        verify(fileStorage, never()).delete(anyString());
    }

    @Test
    void allowsDeletingAStuckDocument() {
        Document stuck = document(DocumentStatus.processing, Instant.now().minus(2, ChronoUnit.HOURS));
        when(documents.findById(documentId)).thenReturn(Optional.of(stuck));

        service.delete(admin, documentId);

        verify(documents).delete(stuck);
    }

    @Test
    void unknownDocumentIsNotFound() {
        when(documents.findById(any())).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.delete(admin, documentId));
        assertThrows(ResourceNotFoundException.class, () -> service.get(documentId));
    }
}
