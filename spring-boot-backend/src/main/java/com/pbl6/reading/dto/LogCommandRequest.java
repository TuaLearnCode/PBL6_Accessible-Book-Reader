package com.pbl6.reading.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record LogCommandRequest(
        @NotBlank @Size(max = 60) String command,
        @Size(max = 500) String recognizedText,
        @NotNull Boolean success) {
}
