package com.pbl6.reading.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Ảnh cắt một vùng (hình, biểu đồ, công thức, bảng) của trang chụp camera-mode, base64 JPEG/PNG tối đa ~2MB.
 * App phân tích bố cục và OCR trên điện thoại, chỉ gửi vùng cần AI mô tả.
 */
public record VisionDescribeRequest(
        @NotNull(message = "Thiếu loại vùng ảnh")
        VisionKind kind,
        @NotBlank(message = "Thiếu ảnh")
        @Size(max = 2_900_000, message = "Ảnh vượt quá 2MB")
        String imageBase64) {
}
