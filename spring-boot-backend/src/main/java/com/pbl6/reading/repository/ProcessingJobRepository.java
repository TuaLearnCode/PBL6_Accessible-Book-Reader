package com.pbl6.reading.repository;

import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.enums.JobStatus;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProcessingJobRepository
        extends JpaRepository<ProcessingJob, UUID>, JpaSpecificationExecutor<ProcessingJob> {
    Optional<ProcessingJob> findByIdAndDocumentOwnerId(UUID id, UUID ownerId);

    @Override
    @EntityGraph(attributePaths = {"document", "page"})
    Page<ProcessingJob> findAll(Specification<ProcessingJob> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"document", "page"})
    List<ProcessingJob> findByDocumentIdOrderByCreatedAtDesc(UUID documentId);

    /** Mỗi dòng là [status, count] cho job tạo từ mốc thời gian. */
    @Query("select j.status, count(j) from ProcessingJob j where j.createdAt >= :since group by j.status")
    List<Object[]> countByStatusSince(@Param("since") Instant since);

    @Query("select avg(j.durationMs) from ProcessingJob j where j.createdAt >= :since and j.durationMs is not null")
    Double avgDurationSince(@Param("since") Instant since);

    @Query("select max(j.durationMs) from ProcessingJob j where j.createdAt >= :since and j.durationMs is not null")
    Integer maxDurationSince(@Param("since") Instant since);

    /** Job còn queued/running quá lâu thường là xử lý bị treo (vd. backend khởi động lại giữa chừng). */
    long countByStatusInAndCreatedAtBefore(Collection<JobStatus> statuses, Instant before);

    long countByStatusAndCreatedAtAfter(JobStatus status, Instant after);
}
