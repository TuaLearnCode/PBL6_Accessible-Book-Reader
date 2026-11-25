package com.pbl6.reading.dto;

import java.time.Instant;

/** Thông tin tài khoản và mức độ sử dụng (để Admin kiểm tra trước khi khóa/kích hoạt). */
public record AdminUserDetailResponse(
        ProfileResponse profile,
        long documentCount,
        long readingSessionCount,
        long readingSeconds,
        Instant lastReadAt) {
}
