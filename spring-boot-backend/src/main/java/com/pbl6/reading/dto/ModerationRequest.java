package com.pbl6.reading.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Các đoạn văn bản (đã OCR hoặc đọc từ PDF) cần kiểm tra nội dung. Văn bản không được lưu và không ghi log.
 */
public record ModerationRequest(
        @NotEmpty(message = "Thiếu văn bản cần kiểm tra")
        @Size(max = 200, message = "Tối đa 200 đoạn mỗi lần")
        List<@Size(max = 20_000, message = "Mỗi đoạn tối đa 20000 ký tự") String> texts) {
}
