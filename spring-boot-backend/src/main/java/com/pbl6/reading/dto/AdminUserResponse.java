package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Một dòng trong danh sách người dùng của Admin. */
public record AdminUserResponse(
        UUID id,
        String fullName,
        String email,
        AppRole role,
        AccountStatus status,
        BigDecimal readingSpeed,
        Instant createdAt,
        long documentCount) {
}
