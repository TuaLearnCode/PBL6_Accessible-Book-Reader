package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pbl6.reading.dto.UpdatePositionRequest;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.DocumentElement;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.ReadingPosition;
import com.pbl6.reading.entity.ReadingSession;
import com.pbl6.reading.entity.enums.ElementType;
import com.pbl6.reading.entity.enums.ReadingStatus;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.DocumentTableRepository;
import com.pbl6.reading.repository.FigureRepository;
import com.pbl6.reading.repository.FormulaRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.ReadingPositionRepository;
import com.pbl6.reading.repository.ReadingSessionRepository;
import com.pbl6.reading.repository.VoiceCommandLogRepository;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

class ReadingAndContentAccessTest {
    private final UUID owner = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @Test
    void contentIsHiddenFromNonOwners() {
        DocumentRepository documents = mock(DocumentRepository.class);
        when(documents.findByIdAndOwnerId(any(), any())).thenReturn(Optional.empty());
        var service = new DocumentContentService(documents, mock(DocumentPageRepository.class),
            mock(DocumentElementRepository.class), mock(FormulaRepository.class), mock(FigureRepository.class),
            mock(DocumentTableRepository.class), mock(ProcessingJobRepository.class), mock(AiClient.class),
            mock(PlatformTransactionManager.class));
        assertThrows(ResourceNotFoundException.class, () -> service.getDocument(other, UUID.randomUUID()));
        assertThrows(ResourceNotFoundException.class, () -> service.getPage(other, UUID.randomUUID(), 1));
    }

    @Test
    void jobIsHiddenFromNonOwners() {
        ProcessingJobRepository jobs = mock(ProcessingJobRepository.class);
        when(jobs.findByIdAndDocumentOwnerId(any(), any())).thenReturn(Optional.empty());
        var service = new DocumentContentService(mock(DocumentRepository.class), mock(DocumentPageRepository.class),
            mock(DocumentElementRepository.class), mock(FormulaRepository.class), mock(FigureRepository.class),
            mock(DocumentTableRepository.class), jobs, mock(AiClient.class), mock(PlatformTransactionManager.class));
        assertThrows(ResourceNotFoundException.class, () -> service.getJob(other, UUID.randomUUID()));
    }

    @Test
    void sessionRequiresOwnedDocument() {
        DocumentRepository documents = mock(DocumentRepository.class);
        when(documents.findByIdAndOwnerId(any(), any())).thenReturn(Optional.empty());
        var service = new ReadingSessionService(mock(ReadingSessionRepository.class),
            mock(ReadingPositionRepository.class), documents, mock(DocumentPageRepository.class),
            mock(DocumentElementRepository.class), mock(ProfileRepository.class), mock(VoiceCommandLogRepository.class));
        assertThrows(ResourceNotFoundException.class, () -> service.start(other, UUID.randomUUID()));
    }

    @Test
    void updatePositionMovesToNewPageResetsElementAndSentence() {
        UUID sessionId = UUID.randomUUID();
        UUID documentId = UUID.randomUUID();
        Document document = new Document();
        ReflectionTestUtils.setField(document, "id", documentId);
        ReadingSession session = new ReadingSession();
        ReflectionTestUtils.setField(session, "id", sessionId);
        session.setDocument(document);
        session.setStatus(ReadingStatus.reading);

        DocumentPage page1 = page(UUID.randomUUID(), 1);
        DocumentPage page2 = page(UUID.randomUUID(), 2);
        DocumentElement oldElement = new DocumentElement();
        ReflectionTestUtils.setField(oldElement, "id", UUID.randomUUID());
        oldElement.setPage(page1);
        oldElement.setType(ElementType.paragraph);
        ReadingPosition position = new ReadingPosition();
        position.setSession(session);
        position.setPage(page1);
        position.setElement(oldElement);
        position.setSentenceIndex(4);

        ReadingSessionRepository sessions = mock(ReadingSessionRepository.class);
        ReadingPositionRepository positions = mock(ReadingPositionRepository.class);
        DocumentPageRepository pages = mock(DocumentPageRepository.class);
        when(sessions.findByIdAndUserId(sessionId, owner)).thenReturn(Optional.of(session));
        when(positions.findById(sessionId)).thenReturn(Optional.of(position));
        when(pages.findByDocumentIdAndPageNumber(documentId, 2)).thenReturn(Optional.of(page2));

        var service = new ReadingSessionService(sessions, positions, mock(DocumentRepository.class), pages,
            mock(DocumentElementRepository.class), mock(ProfileRepository.class), mock(VoiceCommandLogRepository.class));
        var response = service.updatePosition(owner, sessionId,
            new UpdatePositionRequest(2, null, null, new BigDecimal("1.50"), null, 42));

        assertEquals(2, response.position().pageNumber());
        assertEquals(0, response.position().sentenceIndex());
        assertEquals(new BigDecimal("1.50"), response.position().speed());
        assertEquals(null, response.position().elementId());
        assertEquals(42, response.readingSeconds());
        assertEquals(42, session.getReadingSeconds());
    }

    @Test
    void updatePositionRejectsOtherUsersSession() {
        ReadingSessionRepository sessions = mock(ReadingSessionRepository.class);
        when(sessions.findByIdAndUserId(any(), any())).thenReturn(Optional.empty());
        var service = new ReadingSessionService(sessions, mock(ReadingPositionRepository.class),
            mock(DocumentRepository.class), mock(DocumentPageRepository.class), mock(DocumentElementRepository.class),
            mock(ProfileRepository.class), mock(VoiceCommandLogRepository.class));
        assertThrows(ResourceNotFoundException.class, () -> service.updatePosition(other, UUID.randomUUID(),
            new UpdatePositionRequest(1, null, 0, null, null, null)));
    }

    private static DocumentPage page(UUID id, int number) {
        DocumentPage page = new DocumentPage();
        ReflectionTestUtils.setField(page, "id", id);
        page.setPageNumber(number);
        return page;
    }
}
