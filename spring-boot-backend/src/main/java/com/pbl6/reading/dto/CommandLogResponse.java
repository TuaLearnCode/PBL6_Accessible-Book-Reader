package com.pbl6.reading.dto;

import java.time.Instant;

public record CommandLogResponse(Long id, String command, String recognizedText, boolean success, Instant createdAt) {
}
