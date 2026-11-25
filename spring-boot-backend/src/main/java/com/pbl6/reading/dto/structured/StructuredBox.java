package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Khung bao chuẩn hoá 0..1 theo kích thước trang. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record StructuredBox(double x, double y, double w, double h) {
}
