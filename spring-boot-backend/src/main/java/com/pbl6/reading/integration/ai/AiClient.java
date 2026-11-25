package com.pbl6.reading.integration.ai;

import com.pbl6.reading.dto.VisionDescribeResponse;
import com.pbl6.reading.dto.VisionKind;
import com.pbl6.reading.dto.structured.PdfAnalysis;
import com.pbl6.reading.dto.structured.StructuredElement;
import com.pbl6.reading.dto.structured.StructuredPage;
import java.util.List;

/** Cổng gọi Python AI Service (FastAPI). Chỉ Backend được gọi, Android không gọi trực tiếp. */
public interface AiClient {
    PdfAnalysis analyzePdf(String pdfRelativePath);

    StructuredPage processPdfPage(String pdfRelativePath, int pageNumber);

    String summarize(List<StructuredElement> elements);

    /** Mô tả ảnh vùng cắt của trang chụp (camera-mode) bằng OpenAI qua ai-service. */
    VisionDescribeResponse describeImage(VisionKind kind, String imageBase64);

    /** AI service có đang trả lời /health không (không ném lỗi). */
    boolean health();
}
