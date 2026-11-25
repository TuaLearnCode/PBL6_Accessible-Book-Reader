package com.pbl6.reading.repository;

import com.pbl6.reading.entity.SystemLog;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SystemLogRepository extends JpaRepository<SystemLog, Long>, JpaSpecificationExecutor<SystemLog> {
    @Override
    @EntityGraph(attributePaths = "actorUser")
    Page<SystemLog> findAll(Specification<SystemLog> spec, Pageable pageable);

    long countByLevelAndCreatedAtAfter(String level, Instant after);
}
