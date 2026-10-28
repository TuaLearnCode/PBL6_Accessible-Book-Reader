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
@Table(name = "formulas", schema = "public")
@Getter @Setter @NoArgsConstructor
public class Formula {
    @Id @Column(name = "element_id") private UUID elementId;
    @MapsId @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "element_id") private DocumentElement element;
    private String latex;
    @Column(name = "spoken_text") private String spokenText;
    @Column(name = "cropped_image_url") private String croppedImageUrl;
}
