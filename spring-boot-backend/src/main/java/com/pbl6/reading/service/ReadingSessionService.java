package com.pbl6.reading.service;

import com.pbl6.reading.dto.CommandLogResponse;
import com.pbl6.reading.dto.LogCommandRequest;
import com.pbl6.reading.dto.ReadingHistoryItem;
import com.pbl6.reading.dto.ReadingSessionResponse;
import com.pbl6.reading.dto.UpdatePositionRequest;
import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.DocumentElement;
import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.ReadingPosition;
import com.pbl6.reading.entity.ReadingSession;
import com.pbl6.reading.entity.VoiceCommandLog;
import com.pbl6.reading.entity.enums.ReadingStatus;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.ReadingPositionRepository;
import com.pbl6.reading.repository.ReadingSessionRepository;
import com.pbl6.reading.repository.VoiceCommandLogRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reading Session: lưu và khôi phục vị trí đọc (trang, phần tử, câu, tốc độ). */
@Service
@org.springframework.context.annotation.Profile("connected")
public class ReadingSessionService {
    private final ReadingSessionRepository sessionRepository;
    private final ReadingPositionRepository positionRepository;
    private final DocumentRepository documentRepository;
    private final DocumentPageRepository pageRepository;
    private final DocumentElementRepository elementRepository;
    private final ProfileRepository profileRepository;
    private final VoiceCommandLogRepository commandLogRepository;

    public ReadingSessionService(ReadingSessionRepository sessionRepository,
            ReadingPositionRepository positionRepository, DocumentRepository documentRepository,
            DocumentPageRepository pageRepository, DocumentElementRepository elementRepository,
            ProfileRepository profileRepository, VoiceCommandLogRepository commandLogRepository) {
        this.sessionRepository = sessionRepository;
        this.positionRepository = positionRepository;
        this.documentRepository = documentRepository;
        this.pageRepository = pageRepository;
        this.elementRepository = elementRepository;
        this.profileRepository = profileRepository;
        this.commandLogRepository = commandLogRepository;
    }

    /** Mở lại phiên gần nhất chưa hoàn thành của tài liệu, hoặc tạo phiên mới từ đầu tài liệu. */
    @Transactional
    public ReadingSessionResponse start(UUID userId, UUID documentId) {
        Document document = documentRepository.findByIdAndOwnerId(documentId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài liệu"));
        ReadingSession session = sessionRepository
            .findFirstByUserIdAndDocumentIdOrderByLastAccessedAtDesc(userId, documentId)
            .filter(existing -> existing.getStatus() != ReadingStatus.completed)
            .orElse(null);
        if (session == null) {
            session = new ReadingSession();
            session.setUser(profileRepository.getReferenceById(userId));
            session.setDocument(document);
            session = sessionRepository.saveAndFlush(session);
            positionRepository.save(initialPosition(session, userId));
        }
        session.setStatus(ReadingStatus.reading);
        session.setLastAccessedAt(Instant.now());
        sessionRepository.save(session);
        return toResponse(session);
    }

    @Transactional(readOnly = true)
    public ReadingSessionResponse get(UUID userId, UUID sessionId) {
        return toResponse(ownedSession(userId, sessionId));
    }

    @Transactional
    public ReadingSessionResponse updatePosition(UUID userId, UUID sessionId, UpdatePositionRequest request) {
        ReadingSession session = ownedSession(userId, sessionId);
        ReadingPosition position = positionRepository.findById(session.getId())
            .orElseGet(() -> initialPosition(session, userId));

        boolean moved = false;
        if (request.pageNumber() != null) {
            DocumentPage page = pageRepository
                .findByDocumentIdAndPageNumber(session.getDocument().getId(), request.pageNumber())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy trang tài liệu"));
            if (position.getPage() == null || !position.getPage().getId().equals(page.getId())) {
                moved = true;
                position.setElement(null);
            }
            position.setPage(page);
        }
        if (request.elementId() != null) {
            DocumentElement element = elementRepository.findById(request.elementId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần tử"));
            if (position.getPage() == null || !element.getPage().getId().equals(position.getPage().getId())) {
                throw new ResourceNotFoundException("Phần tử không thuộc trang đang đọc");
            }
            if (position.getElement() == null || !position.getElement().getId().equals(element.getId())) {
                moved = true;
            }
            position.setElement(element);
        }
        if (request.sentenceIndex() != null) {
            position.setSentenceIndex(request.sentenceIndex());
        } else if (moved) {
            position.setSentenceIndex(0);
        }
        if (request.speed() != null) {
            position.setSpeed(request.speed());
        }
        positionRepository.save(position);

        if (request.status() != null) {
            session.setStatus(request.status());
            session.setEndedAt(request.status() == ReadingStatus.completed ? Instant.now() : null);
        }
        if (request.readingSecondsDelta() != null && request.readingSecondsDelta() > 0) {
            session.setReadingSeconds(session.getReadingSeconds() + request.readingSecondsDelta());
        }
        session.setLastAccessedAt(Instant.now());
        sessionRepository.save(session);
        return toResponse(session);
    }

    /** Lịch sử đọc: mỗi tài liệu một dòng, vị trí cuối theo phiên gần nhất, thời gian đọc cộng dồn các phiên. */
    @Transactional(readOnly = true)
    public List<ReadingHistoryItem> history(UUID userId) {
        List<ReadingSession> sessions = sessionRepository.findTop200ByUserIdOrderByLastAccessedAtDesc(userId);
        Map<UUID, ReadingPosition> positions = new LinkedHashMap<>();
        positionRepository.findAllById(sessions.stream().map(ReadingSession::getId).toList())
            .forEach(position -> positions.put(position.getSessionId(), position));
        Map<UUID, Long> secondsByDocument = new LinkedHashMap<>();
        for (ReadingSession session : sessions) {
            secondsByDocument.merge(session.getDocument().getId(), (long) session.getReadingSeconds(), Long::sum);
        }
        Map<UUID, ReadingHistoryItem> latest = new LinkedHashMap<>();
        for (ReadingSession session : sessions) { // đã sắp xếp mới nhất trước
            UUID documentId = session.getDocument().getId();
            if (latest.containsKey(documentId)) {
                continue;
            }
            ReadingPosition position = positions.get(session.getId());
            latest.put(documentId, new ReadingHistoryItem(documentId, session.getId(),
                session.getDocument().getTitle(), session.getDocument().getStatus(), session.getStatus(),
                position == null || position.getPage() == null ? null : position.getPage().getPageNumber(),
                position == null || position.getElement() == null ? null : position.getElement().getId(),
                position == null ? null : position.getSentenceIndex(),
                secondsByDocument.get(documentId), session.getLastAccessedAt()));
        }
        return List.copyOf(latest.values());
    }

    /** Ghi lịch sử lệnh điều khiển đọc (gõ hoặc giọng nói) của một phiên. */
    @Transactional
    public CommandLogResponse logCommand(UUID userId, UUID sessionId, LogCommandRequest request) {
        ReadingSession session = ownedSession(userId, sessionId);
        VoiceCommandLog entry = new VoiceCommandLog();
        entry.setSession(session);
        entry.setCommand(request.command().trim());
        entry.setRecognizedText(request.recognizedText());
        entry.setSuccess(request.success());
        return toResponse(commandLogRepository.save(entry));
    }

    @Transactional(readOnly = true)
    public List<CommandLogResponse> commands(UUID userId, UUID sessionId) {
        ownedSession(userId, sessionId);
        return commandLogRepository.findTop50BySessionIdOrderByCreatedAtDesc(sessionId).stream()
            .map(ReadingSessionService::toResponse).toList();
    }

    private static CommandLogResponse toResponse(VoiceCommandLog log) {
        return new CommandLogResponse(log.getId(), log.getCommand(), log.getRecognizedText(), log.getSuccess(),
            log.getCreatedAt());
    }

    private ReadingPosition initialPosition(ReadingSession session, UUID userId) {
        ReadingPosition position = new ReadingPosition();
        position.setSession(session);
        DocumentPage first = pageRepository.findByDocumentIdAndPageNumber(session.getDocument().getId(), 1)
            .orElse(null);
        position.setPage(first);
        if (first != null) {
            position.setElement(elementRepository.findFirstByPageIdOrderByReadingOrder(first.getId()).orElse(null));
        }
        BigDecimal speed = profileRepository.findById(userId).map(Profile::getReadingSpeed)
            .orElse(new BigDecimal("1.00"));
        position.setSpeed(speed);
        return position;
    }

    private ReadingSession ownedSession(UUID userId, UUID sessionId) {
        return sessionRepository.findByIdAndUserId(sessionId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiên đọc"));
    }

    private ReadingSessionResponse toResponse(ReadingSession session) {
        ReadingSessionResponse.Position position = positionRepository.findById(session.getId())
            .map(p -> new ReadingSessionResponse.Position(
                p.getPage() == null ? null : p.getPage().getPageNumber(),
                p.getElement() == null ? null : p.getElement().getId(),
                p.getSentenceIndex(), p.getSpeed()))
            .orElse(null);
        return new ReadingSessionResponse(session.getId(), session.getDocument().getId(), session.getStatus(),
            session.getReadingSeconds(), position);
    }
}
