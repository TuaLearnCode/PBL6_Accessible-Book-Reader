package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.integration.storage.FileStorage;
import com.pbl6.reading.integration.storage.StorageException;
import com.pbl6.reading.integration.storage.StoredFile;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

class DocumentServicePdfUploadTest {
    @TempDir Path tempDir;

    private final UUID documentId = UUID.randomUUID();
    private final UUID jobId = UUID.randomUUID();
    private DocumentRepository documents;
    private ProcessingJobRepository jobs;
    private FileStorage storage;
    private ApplicationEventPublisher publisher;
    private DocumentService service;

    @BeforeEach
    void setUp() {
        documents = mock(DocumentRepository.class);
        jobs = mock(ProcessingJobRepository.class);
        storage = mock(FileStorage.class);
        publisher = mock(ApplicationEventPublisher.class);
        when(documents.saveAndFlush(any(Document.class))).thenAnswer(call -> {
            Document document = call.getArgument(0);
            ReflectionTestUtils.setField(document, "id", documentId);
            return document;
        });
        when(documents.save(any(Document.class))).thenAnswer(call -> call.getArgument(0));
        when(jobs.save(any(ProcessingJob.class))).thenAnswer(call -> {
            ProcessingJob job = call.getArgument(0);
            ReflectionTestUtils.setField(job, "id", jobId);
            return job;
        });
        service = new DocumentService(documents, mock(ProfileRepository.class),
            jobs, storage, tempDir.toString(), publisher);
    }

    private static MockMultipartFile pdf() {
        return new MockMultipartFile("file", "bai-giang.pdf", "application/pdf", "%PDF-1.4 demo".getBytes());
    }

    @Test
    void storesPdfLocallyAndOnCloudinaryThenQueuesProcessing() {
        when(storage.upload(any(byte[].class), eq(documentId + "-pdf")))
            .thenReturn(new StoredFile("https://res.cloudinary.com/demo/image/upload/v1/pbl6/x-pdf.pdf", "pbl6/x-pdf"));

        var response = service.upload(UUID.randomUUID(), pdf(), DocumentSource.pdf);

        assertEquals(documentId, response.documentId());
        assertEquals(jobId, response.jobId());
        assertNull(response.pageId());
        assertTrue(Files.exists(tempDir.resolve("documents").resolve(documentId.toString()).resolve("original.pdf")));
        ArgumentCaptor<Document> saved = ArgumentCaptor.forClass(Document.class);
        verify(documents).save(saved.capture());
        assertEquals("https://res.cloudinary.com/demo/image/upload/v1/pbl6/x-pdf.pdf", saved.getValue().getFileUrl());
        assertEquals("pbl6/x-pdf", saved.getValue().getCloudinaryPublicId());
        ArgumentCaptor<ProcessingJob> job = ArgumentCaptor.forClass(ProcessingJob.class);
        verify(jobs).save(job.capture());
        assertEquals("pdf_parse", job.getValue().getJobType());
        verify(publisher).publishEvent(new DocumentUploadedEvent(documentId, jobId));
    }

    @Test
    void cloudinaryFailureDoesNotBlockPdfProcessing() {
        when(storage.upload(any(byte[].class), anyString())).thenThrow(new StorageException("hết dung lượng"));

        service.upload(UUID.randomUUID(), pdf(), DocumentSource.pdf);

        ArgumentCaptor<Document> saved = ArgumentCaptor.forClass(Document.class);
        verify(documents).save(saved.capture());
        assertEquals("documents/" + documentId + "/original.pdf", saved.getValue().getFileUrl());
        assertNull(saved.getValue().getCloudinaryPublicId());
        verify(publisher).publishEvent(new DocumentUploadedEvent(documentId, jobId));
    }
}
