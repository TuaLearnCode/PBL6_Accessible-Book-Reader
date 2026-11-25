package com.pbl6.reading.repository;

import com.pbl6.reading.entity.ReadingPosition;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReadingPositionRepository extends JpaRepository<ReadingPosition, UUID> {
}
