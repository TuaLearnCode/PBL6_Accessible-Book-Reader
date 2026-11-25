package com.pbl6.reading.repository;

import com.pbl6.reading.entity.VoiceCommandLog;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VoiceCommandLogRepository extends JpaRepository<VoiceCommandLog, Long> {
    List<VoiceCommandLog> findTop50BySessionIdOrderByCreatedAtDesc(java.util.UUID sessionId);
}
