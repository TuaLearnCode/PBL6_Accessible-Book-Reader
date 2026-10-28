package com.pbl6.reading.entity;

import com.pbl6.reading.entity.enums.JobStatus;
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
@Table(name = "processing_jobs", schema = "public")
@Getter @Setter @NoArgsConstructor
public class ProcessingJob {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "document_id", nullable = false) private Document document;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "page_id") private DocumentPage page;
    @Column(name = "job_type", nullable = false) private String jobType;
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "job_status") private JobStatus status = JobStatus.queued;
    @Column(name = "attempt_count", nullable = false) private Integer attemptCount = 0;
    @Column(name = "duration_ms") private Integer durationMs;
    @Column(name = "error_message") private String errorMessage;
    @Column(name = "request_id") private String requestId;
    @CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "finished_at") private Instant finishedAt;
}
