package com.pbl6.reading.dto.structured;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record StructuredGeometry(List<String> shapes, List<String> relations, String description) {
}
