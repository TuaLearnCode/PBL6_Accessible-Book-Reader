package com.pbl6.reading.entity;

import com.pbl6.reading.entity.enums.ElementType;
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
import java.math.BigDecimal;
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
@Table(name = "document_elements", schema = "public",
    uniqueConstraints = @UniqueConstraint(columnNames = {"page_id", "reading_order"}))
@Getter
@Setter
@NoArgsConstructor
public class DocumentElement {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "page_id", nullable = false) private DocumentPage page;
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "element_type") private ElementType type;
    @Column(name = "reading_order", nullable = false) private Integer readingOrder;
    @Column(name = "text_content") private String textContent;
    @Column(name = "spoken_text") private String spokenText;
    @JdbcTypeCode(SqlTypes.JSON) @Column(name = "bounding_box", columnDefinition = "jsonb")
    private Map<String, Object> boundingBox;
    @Column(precision = 5, scale = 4) private BigDecimal confidence;
    @JdbcTypeCode(SqlTypes.JSON) @Column(name = "extra_data", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> extraData = new HashMap<>();
    @CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
}
