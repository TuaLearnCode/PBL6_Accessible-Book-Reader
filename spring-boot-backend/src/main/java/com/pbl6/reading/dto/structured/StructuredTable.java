package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record StructuredTable(int rows, int cols, List<List<String>> cells, String summary) {
}
