package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pbl6.reading.dto.LogCommandRequest;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.ReadingPosition;
import com.pbl6.reading.entity.ReadingSession;
import com.pbl6.reading.entity.VoiceCommandLog;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.ReadingStatus;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.ReadingPositionRepository;
import com.pbl6.reading.repository.ReadingSessionRepository;
import com.pbl6.reading.repository.VoiceCommandLogRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

class ReadingHistoryTest {
    private final UUID user = UUID.randomUUID();
    private ReadingSessionRepository sessions;
    private ReadingPositionRepository positions;
    private VoiceCommandLogRepository commandLogs;
    private ReadingSessionService service;

    @BeforeEach
    void setUp() {
        sessions = mock(ReadingSessionRepository.class);
        positions = mock(ReadingPositionRepository.class);
        commandLogs = mock(VoiceCommandLogRepository.class);
        service = new ReadingSessionService(sessions, positions, mock(DocumentRepository.class),
            mock(DocumentPageRepository.class), mock(DocumentElementRepository.class), mock(ProfileRepository.class),
            commandLogs);
    }

    private ReadingSession session(Document document, int seconds, Instant lastAccessed) {
        ReadingSession session = new ReadingSession();
        ReflectionTestUtils.setField(session, "id", UUID.randomUUID());
        session.setDocument(document);
        session.setStatus(ReadingStatus.paused);
        session.setReadingSeconds(seconds);
        session.setLastAccessedAt(lastAccessed);
        return session;
    }

    private Document document(String title) {
        Document document = new Document();
        ReflectionTestUtils.setField(document, "id", UUID.randomUUID());
        document.setTitle(title);
        document.setStatus(DocumentStatus.completed);
        return document;
    }

    @Test
    void historyHasOneRowPerDocumentWithSummedTimeAndLatestPosition() {
        Document a = document("Sách A");
        Document b = document("Sách B");
        ReadingSession newestA = session(a, 120, Instant.parse("2026-11-18T10:00:00Z"));
        ReadingSession onlyB = session(b, 30, Instant.parse("2026-11-17T10:00:00Z"));
        ReadingSession olderA = session(a, 300, Instant.parse("2026-11-10T10:00:00Z"));
        when(sessions.findTop200ByUserIdOrderByLastAccessedAtDesc(user)).thenReturn(List.of(newestA, onlyB, olderA));

        DocumentPage page = new DocumentPage();
        page.setPageNumber(7);
        ReadingPosition position = new ReadingPosition();
        position.setSession(newestA);
        position.setPage(page);
        position.setSentenceIndex(3);
        ReflectionTestUtils.setField(position, "sessionId", newestA.getId());
        when(positions.findAllById(any())).thenReturn(List.of(position));

        var history = service.history(user);

        assertEquals(2, history.size());
        assertEquals("Sách A", history.get(0).title());
        assertEquals(420, history.get(0).readingSeconds());
        assertEquals(7, history.get(0).pageNumber());
        assertEquals(3, history.get(0).sentenceIndex());
        assertEquals("Sách B", history.get(1).title());
        assertEquals(30, history.get(1).readingSeconds());
    }

    @Test
    void logsCommandForOwnedSession() {
        Document document = document("A");
        ReadingSession session = session(document, 0, Instant.now());
        UUID sessionId = (UUID) ReflectionTestUtils.getField(session, "id");
        when(sessions.findByIdAndUserId(sessionId, user)).thenReturn(Optional.of(session));
        when(commandLogs.save(any(VoiceCommandLog.class))).thenAnswer(call -> call.getArgument(0));

        var result = service.logCommand(user, sessionId, new LogCommandRequest(" nextPage ", "trang sau", true));

        ArgumentCaptor<VoiceCommandLog> saved = ArgumentCaptor.forClass(VoiceCommandLog.class);
        verify(commandLogs).save(saved.capture());
        assertEquals("nextPage", saved.getValue().getCommand());
        assertEquals("trang sau", saved.getValue().getRecognizedText());
        assertTrue(result.success());
    }

    @Test
    void cannotLogOrReadCommandsOfOthersSession() {
        when(sessions.findByIdAndUserId(any(), any())).thenReturn(Optional.empty());
        UUID sessionId = UUID.randomUUID();
        assertThrows(ResourceNotFoundException.class,
            () -> service.logCommand(user, sessionId, new LogCommandRequest("x", null, false)));
        assertThrows(ResourceNotFoundException.class, () -> service.commands(user, sessionId));
        verify(commandLogs, never()).save(any());
    }
}
