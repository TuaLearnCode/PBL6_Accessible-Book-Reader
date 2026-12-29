package com.pbl6.reading.dto;

import java.util.List;

/** Kết quả theo đúng thứ tự các đoạn đã gửi. */
public record ModerationResponse(List<ModerationResult> results) {
}
