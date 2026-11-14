package com.pbl6.reading.repository;

import com.pbl6.reading.entity.DocumentPage;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentPageRepository extends JpaRepository<DocumentPage, UUID> {
}
