package com.pbl6.reading.service;

import com.pbl6.reading.dto.VisionDescribeRequest;
import com.pbl6.reading.dto.VisionDescribeResponse;
import com.pbl6.reading.integration.ai.AiClient;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/**
 * Chuyển ảnh vùng cắt của trang chụp sang AI service (OpenAI) để mô tả. Ảnh không được lưu;
 * chỉ ghi log loại vùng và kích thước để theo dõi chi phí.
 */
@Service
@Profile("connected")
public class VisionService {
    private static final Logger log = LoggerFactory.getLogger(VisionService.class);

    private final AiClient aiClient;

    public VisionService(AiClient aiClient) {
        this.aiClient = aiClient;
    }

    public VisionDescribeResponse describe(UUID userId, VisionDescribeRequest request) {
        log.info("Mô tả ảnh vùng {} ({} ký tự base64) cho người dùng {}", request.kind(),
            request.imageBase64().length(), userId);
        return aiClient.describeImage(request.kind(), request.imageBase64());
    }
}
