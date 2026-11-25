package com.pbl6.reading.entity;

import com.pbl6.reading.entity.enums.ReadingStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "reading_sessions", schema = "public")
@Getter @Setter @NoArgsConstructor
public class ReadingSession {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false) private Profile user;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "document_id", nullable = false) private Document document;
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "reading_status") private ReadingStatus status = ReadingStatus.paused;
    @CreationTimestamp @Column(name = "started_at", nullable = false, updatable = false) private Instant startedAt;
    @CreationTimestamp @Column(name = "last_accessed_at", nullable = false) private Instant lastAccessedAt;
    @Column(name = "ended_at") private Instant endedAt;
    @Column(name = "reading_seconds", nullable = false) private Integer readingSeconds = 0;
}
