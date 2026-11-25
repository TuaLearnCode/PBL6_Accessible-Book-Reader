package com.pbl6.reading.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateReadingSessionRequest(@NotNull UUID documentId) {
}
