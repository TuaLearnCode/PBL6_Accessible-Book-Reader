package com.pbl6.reading.dto;

import com.pbl6.reading.entity.SystemLog;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record AdminLogResponse(
        Long id,
        String level,
        String eventType,
        String message,
        UUID actorUserId,
        String actorEmail,
        Map<String, Object> context,
        Instant createdAt) {

    public static AdminLogResponse from(SystemLog log) {
        return new AdminLogResponse(log.getId(), log.getLevel(), log.getEventType(), log.getMessage(),
            log.getActorUser() == null ? null : log.getActorUser().getId(),
            log.getActorUser() == null ? null : log.getActorUser().getEmail(), log.getContext(), log.getCreatedAt());
    }
}
