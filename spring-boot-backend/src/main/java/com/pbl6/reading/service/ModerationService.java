package com.pbl6.reading.service;

import com.pbl6.reading.dto.ModerationRequest;
import com.pbl6.reading.dto.ModerationResponse;
import com.pbl6.reading.integration.ai.AiClient;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/**
 * Chuyển văn bản sau OCR sang AI service để phân loại nội dung (an toàn / chửi thề / thù ghét / tự hại).
 * Nội dung văn bản không được lưu và không ghi log; chỉ ghi số đoạn để theo dõi tải.
 */
@Service
@Profile("connected")
public class ModerationService {
    private static final Logger log = LoggerFactory.getLogger(ModerationService.class);

    private final AiClient aiClient;

    public ModerationService(AiClient aiClient) {
        this.aiClient = aiClient;
    }

    public ModerationResponse classify(UUID userId, ModerationRequest request) {
        log.info("Kiểm tra nội dung {} đoạn cho người dùng {}", request.texts().size(), userId);
        return aiClient.classifyTexts(request.texts());
    }
}
