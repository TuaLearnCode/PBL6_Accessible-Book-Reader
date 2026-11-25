package com.pbl6.reading.service;

import com.pbl6.reading.entity.SystemLog;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.SystemLogRepository;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Ghi nhật ký hệ thống (system_logs): thao tác của Admin, sự cố xử lý... */
@Component
@Profile("connected")
public class SystemLogWriter {
    public static final String INFO = "info";
    public static final String WARNING = "warning";
    public static final String ERROR = "error";

    private final SystemLogRepository logRepository;
    private final ProfileRepository profileRepository;

    public SystemLogWriter(SystemLogRepository logRepository, ProfileRepository profileRepository) {
        this.logRepository = logRepository;
        this.profileRepository = profileRepository;
    }

    @Transactional
    public void log(String level, String eventType, String message, UUID actorId, Map<String, Object> context) {
        SystemLog entry = new SystemLog();
        entry.setLevel(level);
        entry.setEventType(eventType);
        entry.setMessage(message);
        if (actorId != null) {
            entry.setActorUser(profileRepository.getReferenceById(actorId));
        }
        entry.setContext(context == null ? new HashMap<>() : new HashMap<>(context));
        logRepository.save(entry);
    }
}
