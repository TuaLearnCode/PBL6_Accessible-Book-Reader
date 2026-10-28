package com.pbl6.reading.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Table(name = "reading_positions", schema = "public")
@Getter @Setter @NoArgsConstructor
public class ReadingPosition {
    @Id @Column(name = "session_id") private UUID sessionId;
    @MapsId @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id") private ReadingSession session;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "page_id") private DocumentPage page;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "element_id") private DocumentElement element;
    @Column(name = "sentence_index", nullable = false) private Integer sentenceIndex = 0;
    @Column(nullable = false, precision = 4, scale = 2) private BigDecimal speed = new BigDecimal("1.00");
    @UpdateTimestamp @Column(name = "updated_at", nullable = false) private Instant updatedAt;
}
