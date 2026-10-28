package com.pbl6.reading.dto;

import java.time.Instant;
import java.util.List;

public record ApiError(
        Instant timestamp,
        int status,
        String code,
        String message,
        String path,
        List<FieldViolation> errors) {
    public static ApiError of(int status, String code, String message, String path) {
        return new ApiError(Instant.now(), status, code, message, path, List.of());
    }

    public static ApiError validation(int status, String message, String path, List<FieldViolation> errors) {
        return new ApiError(Instant.now(), status, "VALIDATION_ERROR", message, path, errors);
    }
}
