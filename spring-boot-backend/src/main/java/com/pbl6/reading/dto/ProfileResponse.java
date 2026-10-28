package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record ProfileResponse(
        UUID id,
        String fullName,
        String email,
        AppRole role,
        AccountStatus status,
        BigDecimal readingSpeed,
        Instant createdAt,
        Instant updatedAt) {
}
