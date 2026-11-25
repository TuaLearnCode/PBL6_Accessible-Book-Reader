package com.pbl6.reading.service;

import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.SystemLog;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

/** Bộ lọc tuỳ chọn cho các danh sách của Admin (tham số null nghĩa là không lọc). */
final class AdminSpecs {
    private static final char ESCAPE = '\\';

    private AdminSpecs() {
    }

    static Specification<Profile> profiles(AccountStatus status, AppRole role, String query) {
        return (root, q, cb) -> {
            List<Predicate> parts = new ArrayList<>();
            if (status != null) {
                parts.add(cb.equal(root.get("status"), status));
            }
            if (role != null) {
                parts.add(cb.equal(root.get("role"), role));
            }
            if (hasText(query)) {
                String like = like(query);
                parts.add(cb.or(cb.like(cb.lower(root.get("email")), like, ESCAPE),
                    cb.like(cb.lower(root.get("fullName")), like, ESCAPE)));
            }
            return cb.and(parts.toArray(Predicate[]::new));
        };
    }

    static Specification<Document> documents(DocumentStatus status, UUID ownerId, String query) {
        return (root, q, cb) -> {
            List<Predicate> parts = new ArrayList<>();
            if (status != null) {
                parts.add(cb.equal(root.get("status"), status));
            }
            if (ownerId != null) {
                parts.add(cb.equal(root.get("owner").get("id"), ownerId));
            }
            if (hasText(query)) {
                parts.add(cb.like(cb.lower(root.get("title")), like(query), ESCAPE));
            }
            return cb.and(parts.toArray(Predicate[]::new));
        };
    }

    static Specification<ProcessingJob> jobs(JobStatus status, UUID documentId) {
        return (root, q, cb) -> {
            List<Predicate> parts = new ArrayList<>();
            if (status != null) {
                parts.add(cb.equal(root.get("status"), status));
            }
            if (documentId != null) {
                parts.add(cb.equal(root.get("document").get("id"), documentId));
            }
            return cb.and(parts.toArray(Predicate[]::new));
        };
    }

    static Specification<SystemLog> logs(String level, String eventType, Instant since, String query) {
        return (root, q, cb) -> {
            List<Predicate> parts = new ArrayList<>();
            if (hasText(level)) {
                parts.add(cb.equal(root.get("level"), level));
            }
            if (hasText(eventType)) {
                parts.add(cb.equal(root.get("eventType"), eventType));
            }
            if (since != null) {
                parts.add(cb.greaterThanOrEqualTo(root.<Instant>get("createdAt"), since));
            }
            if (hasText(query)) {
                parts.add(cb.like(cb.lower(root.get("message")), like(query), ESCAPE));
            }
            return cb.and(parts.toArray(Predicate[]::new));
        };
    }

    static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    /** %từ khoá% không phân biệt hoa thường, vô hiệu các ký tự đặc biệt của LIKE. */
    static String like(String value) {
        String escaped = value.trim().toLowerCase()
            .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
