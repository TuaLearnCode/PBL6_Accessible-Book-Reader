package com.pbl6.reading.dto;

/**
 * Kết luận cho một đoạn: label là CLEAN, PROFANITY_VENTING, HATE_SPEECH hoặc SELF_HARM_CRISIS;
 * flagged = nhãn khác CLEAN và độ tin cậy đạt ngưỡng của ai-service.
 */
public record ModerationResult(String label, double confidence, boolean flagged) {
}
