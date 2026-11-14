package com.pbl6.reading.integration.storage;

/** Kết quả lưu một tệp lên kho lưu trữ ngoài (Cloudinary). */
public record StoredFile(String url, String publicId) {
}
