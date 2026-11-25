package com.pbl6.reading.dto;

import java.time.Instant;

/** Thống kê xử lý AI trong một khoảng thời gian gần đây. */
public record AiStatsResponse(
        int days,
        Instant since,
        Documents documents,
        Jobs jobs,
        Pages pages) {

    /** successRate = completed / (completed + partial + failed); null nếu chưa có tài liệu nào xử lý xong. */
    public record Documents(long total, long completed, long partial, long failed, long inProgress,
            Double successRate) {
    }

    public record Jobs(long total, long queued, long running, long completed, long failed, Double avgDurationMs,
            Integer maxDurationMs, long stuck) {
    }

    public record Pages(long completed, long failed, long pending, Double avgProcessingMs) {
    }
}
