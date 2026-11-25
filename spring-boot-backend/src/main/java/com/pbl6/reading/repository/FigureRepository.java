package com.pbl6.reading.repository;

import com.pbl6.reading.entity.Figure;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FigureRepository extends JpaRepository<Figure, UUID> {
}
