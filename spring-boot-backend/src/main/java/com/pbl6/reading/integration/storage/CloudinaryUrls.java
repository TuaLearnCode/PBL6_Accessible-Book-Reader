package com.pbl6.reading.integration.storage;

import java.util.Optional;

/** Dựng URL Cloudinary dẫn xuất. PDF tải lên dạng "image" nên Cloudinary có thể render từng trang thành ảnh. */
public final class CloudinaryUrls {
    private static final String UPLOAD_SEGMENT = "/image/upload/";

    private CloudinaryUrls() {
    }

    /**
     * Ảnh JPEG của trang {@code pageNumber} (từ 1) của một PDF đã tải lên Cloudinary.
     * Trả empty nếu URL không phải URL Cloudinary dạng image/upload (ví dụ đường dẫn cục bộ).
     */
    public static Optional<String> pdfPageImage(String pdfUrl, int pageNumber) {
        if (pdfUrl == null || pageNumber < 1 || !pdfUrl.startsWith("http")) {
            return Optional.empty();
        }
        int index = pdfUrl.indexOf(UPLOAD_SEGMENT);
        if (index < 0) {
            return Optional.empty();
        }
        String head = pdfUrl.substring(0, index + UPLOAD_SEGMENT.length());
        String tail = pdfUrl.substring(index + UPLOAD_SEGMENT.length());
        int dot = tail.lastIndexOf('.');
        String withoutExtension = dot > tail.lastIndexOf('/') ? tail.substring(0, dot) : tail;
        return Optional.of(head + "pg_" + pageNumber + ",f_jpg,q_auto/" + withoutExtension + ".jpg");
    }
}
