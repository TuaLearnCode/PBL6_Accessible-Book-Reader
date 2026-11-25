package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.AccountStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateAccountStatusRequest(
        @NotNull AccountStatus status,
        @Size(max = 300) String reason) {
}
