package com.pbl6.reading.dto;

import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.enums.JobStatus;
import java.time.Instant;
import java.util.UUID;

/** Một request xử lý AI: trạng thái, số lần thử, thời gian xử lý và lỗi (nếu có). */
public record AdminJobResponse(
        UUID id,
        UUID documentId,
        String documentTitle,
        Integer pageNumber,
        String jobType,
        JobStatus status,
        Integer attemptCount,
        Integer durationMs,
        String errorMessage,
        String requestId,
        Instant createdAt,
        Instant finishedAt) {

    /** Cần document/page đã được nạp (entity graph) hoặc đang trong transaction. */
    public static AdminJobResponse from(ProcessingJob job) {
        return new AdminJobResponse(job.getId(), job.getDocument().getId(), job.getDocument().getTitle(),
            job.getPage() == null ? null : job.getPage().getPageNumber(), job.getJobType(), job.getStatus(),
            job.getAttemptCount(), job.getDurationMs(), job.getErrorMessage(), job.getRequestId(),
            job.getCreatedAt(), job.getFinishedAt());
    }
}
