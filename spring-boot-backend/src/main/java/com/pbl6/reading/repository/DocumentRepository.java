package com.pbl6.reading.repository;

import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.enums.DocumentStatus;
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

public interface DocumentRepository extends JpaRepository<Document, UUID>, JpaSpecificationExecutor<Document> {
    List<Document> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);

    Optional<Document> findByIdAndOwnerId(UUID id, UUID ownerId);

    @Override
    @EntityGraph(attributePaths = "owner")
    Page<Document> findAll(Specification<Document> spec, Pageable pageable);

    long countByOwnerId(UUID ownerId);

    long countByStatusIn(Collection<DocumentStatus> statuses);

    /** Đếm tài liệu theo chủ sở hữu: mỗi dòng là [ownerId, count]. */
    @Query("select d.owner.id, count(d) from Document d where d.owner.id in :ids group by d.owner.id")
    List<Object[]> countByOwners(@Param("ids") Collection<UUID> ids);

    /** Mỗi dòng là [status, count] cho tài liệu tạo từ mốc thời gian. */
    @Query("select d.status, count(d) from Document d where d.createdAt >= :since group by d.status")
    List<Object[]> countByStatusSince(@Param("since") Instant since);
}
