package com.pbl6.reading.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "figures", schema = "public")
@Getter @Setter @NoArgsConstructor
public class Figure {
    @Id @Column(name = "element_id") private UUID elementId;
    @MapsId @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "element_id") private DocumentElement element;
    @Column(name = "image_url") private String imageUrl;
    private String description;
    @Column(name = "figure_kind") private String figureKind;
}
