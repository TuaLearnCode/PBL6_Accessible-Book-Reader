package com.pbl6.reading.dto;

import com.pbl6.reading.entity.enums.DocumentStatus;
import java.util.UUID;

/**
 * Kết quả upload PDF. pageId luôn null vì trang chỉ được tạo sau khi phân tích (giữ trường để không đổi
 * hợp đồng API). Camera-mode không còn upload: ảnh được nhận dạng và lưu ngay trên điện thoại.
 */
public record UploadResponse(UUID documentId, UUID pageId, UUID jobId, DocumentStatus status) {
}
