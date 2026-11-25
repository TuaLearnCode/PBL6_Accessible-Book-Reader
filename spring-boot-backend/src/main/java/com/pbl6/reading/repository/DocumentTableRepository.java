package com.pbl6.reading.repository;

import com.pbl6.reading.entity.DocumentTable;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentTableRepository extends JpaRepository<DocumentTable, UUID> {
}
