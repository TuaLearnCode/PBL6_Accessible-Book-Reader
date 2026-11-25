package com.pbl6.reading.integration.storage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class CloudinaryUrlsTest {
    @Test
    void buildsPageImageUrlFromPdfUrl() {
        String pdf = "https://res.cloudinary.com/demo/image/upload/v1699/pbl6/pages/abc-pdf.pdf";
        assertEquals("https://res.cloudinary.com/demo/image/upload/pg_3,f_jpg,q_auto/v1699/pbl6/pages/abc-pdf.jpg",
            CloudinaryUrls.pdfPageImage(pdf, 3).orElseThrow());
    }

    @Test
    void ignoresLocalPathsAndInvalidInput() {
        assertTrue(CloudinaryUrls.pdfPageImage("documents/abc/original.pdf", 1).isEmpty());
        assertTrue(CloudinaryUrls.pdfPageImage(null, 1).isEmpty());
        assertTrue(CloudinaryUrls.pdfPageImage("https://example.com/file.pdf", 1).isEmpty());
        assertTrue(CloudinaryUrls.pdfPageImage("https://res.cloudinary.com/d/image/upload/v1/x.pdf", 0).isEmpty());
    }
}
