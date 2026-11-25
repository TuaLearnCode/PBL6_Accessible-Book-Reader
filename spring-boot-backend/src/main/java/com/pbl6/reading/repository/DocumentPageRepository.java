package com.pbl6.reading.repository;

import com.pbl6.reading.entity.DocumentPage;
import com.pbl6.reading.entity.enums.PageStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DocumentPageRepository extends JpaRepository<DocumentPage, UUID> {
    List<DocumentPage> findByDocumentIdOrderByPageNumber(UUID documentId);

    Optional<DocumentPage> findByDocumentIdAndPageNumber(UUID documentId, Integer pageNumber);

    long countByDocumentIdAndStatus(UUID documentId, PageStatus status);

    /** Mỗi dòng là [status, count] cho trang tạo từ mốc thời gian. */
    @Query("select p.status, count(p) from DocumentPage p where p.createdAt >= :since group by p.status")
    List<Object[]> countByStatusSince(@Param("since") Instant since);

    @Query("select avg(p.processingMs) from DocumentPage p where p.createdAt >= :since and p.processingMs is not null")
    Double avgProcessingMsSince(@Param("since") Instant since);
}
