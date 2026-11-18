package com.pbl6.reading.integration.storage;

/** Kho lưu trữ ảnh gốc của tài liệu. */
public interface FileStorage {
    StoredFile upload(byte[] content, String publicId);

    void delete(String publicId);
}
