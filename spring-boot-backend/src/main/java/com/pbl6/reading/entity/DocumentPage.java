package com.pbl6.reading.entity;

import com.pbl6.reading.entity.enums.PageStatus;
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
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "document_pages", schema = "public", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"document_id", "page_number"}),
    @UniqueConstraint(columnNames = {"id", "document_id"})
})
@Getter
@Setter
@NoArgsConstructor
public class DocumentPage {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "document_id", nullable = false) private Document document;
    @Column(name = "page_number", nullable = false) private Integer pageNumber;
    @Column(name = "image_url") private String imageUrl;
    @Column(name = "extracted_text") private String extractedText;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "structured_content", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> structuredContent = new HashMap<>();
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "page_status") private PageStatus status = PageStatus.pending;
    @Column(name = "error_message") private String errorMessage;
    @Column(name = "processing_ms") private Integer processingMs;
    @CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
}
