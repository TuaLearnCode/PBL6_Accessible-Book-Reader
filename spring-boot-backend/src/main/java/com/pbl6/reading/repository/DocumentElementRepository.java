package com.pbl6.reading.repository;

import com.pbl6.reading.entity.DocumentElement;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DocumentElementRepository extends JpaRepository<DocumentElement, UUID> {
    List<DocumentElement> findByPageIdOrderByReadingOrder(UUID pageId);

    Optional<DocumentElement> findFirstByPageIdOrderByReadingOrder(UUID pageId);

    /** Công thức/hình/bảng con bị xoá theo ON DELETE CASCADE ở DB. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from DocumentElement e where e.page.id = :pageId")
    void deleteByPageId(@Param("pageId") UUID pageId);
}
