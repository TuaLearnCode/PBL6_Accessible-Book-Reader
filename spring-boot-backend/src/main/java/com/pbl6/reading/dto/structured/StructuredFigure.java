package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record StructuredFigure(String kind, String description) {
}
