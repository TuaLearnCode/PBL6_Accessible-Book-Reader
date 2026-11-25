package com.pbl6.reading.dto;

import java.time.Instant;

/** Tình trạng hệ thống để kiểm tra sự cố nhanh. */
public record SystemStatusResponse(
        Instant serverTime,
        String aiService,
        long usersTotal,
        long usersLocked,
        long documentsInProgress,
        long stuckJobs,
        long failedJobsLast24h,
        long errorLogsLast24h,
        long warningLogsLast24h) {
}
