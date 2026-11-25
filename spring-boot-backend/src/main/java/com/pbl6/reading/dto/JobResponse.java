package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import java.util.UUID;

/** Trạng thái job + tiến độ tài liệu, Android poll endpoint này. */
public record JobResponse(
        UUID id,
        UUID documentId,
        String jobType,
        JobStatus status,
        String errorMessage,
        DocumentStatus documentStatus,
        Integer pageCount,
        long completedPages,
        long failedPages) {
}
