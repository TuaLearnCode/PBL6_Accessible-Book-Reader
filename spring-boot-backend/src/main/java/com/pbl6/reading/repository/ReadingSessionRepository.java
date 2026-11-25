package com.pbl6.reading.repository;

import com.pbl6.reading.entity.ReadingSession;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReadingSessionRepository extends JpaRepository<ReadingSession, UUID> {
    Optional<ReadingSession> findByIdAndUserId(UUID id, UUID userId);

    Optional<ReadingSession> findFirstByUserIdAndDocumentIdOrderByLastAccessedAtDesc(UUID userId, UUID documentId);

    List<ReadingSession> findTop200ByUserIdOrderByLastAccessedAtDesc(UUID userId);

    long countByUserId(UUID userId);

    @Query("select coalesce(sum(s.readingSeconds), 0L) from ReadingSession s where s.user.id = :userId")
    long sumReadingSeconds(@Param("userId") UUID userId);

    @Query("select max(s.lastAccessedAt) from ReadingSession s where s.user.id = :userId")
    Instant lastAccessedAt(@Param("userId") UUID userId);
}
