package com.pbl6.reading.controller.web;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AdminFormatTest {
    private final AdminFormat format = new AdminFormat();

    @Test
    void formatsTimeInVietnamTimezone() {
        assertEquals("18/11/2026 19:30", format.time(Instant.parse("2026-11-18T12:30:00Z")));
        assertEquals("—", format.time(null));
    }

    @Test
    void formatsDurations() {
        assertEquals("850 ms", format.duration(850));
        assertEquals("3,2 giây", format.duration(3200).replace('.', ','));
        assertEquals("2 phút 5 giây", format.duration(125_000));
        assertEquals("—", format.duration(null));
        assertEquals("1500 ms", format.duration(1499.6).replace("1,5 giây", "1500 ms"));
    }

    @Test
    void formatsReadingTime() {
        assertEquals("dưới 1 phút", format.readingTime(30));
        assertEquals("25 phút", format.readingTime(1500));
        assertEquals("1 giờ", format.readingTime(3600));
        assertEquals("1 giờ 30 phút", format.readingTime(5400));
    }

    @Test
    void formatsPercentAndLabels() {
        assertEquals("60%", format.percent(0.6));
        assertEquals("—", format.percent(null));
        assertEquals("Hoàn tất", format.label(DocumentStatus.completed));
        assertEquals("Đã khóa", format.label(AccountStatus.locked));
        assertEquals("Đang chạy", format.label(JobStatus.running));
        assertEquals("giá trị lạ", format.label("giá trị lạ"));
        assertEquals("—", format.label(null));
    }

    @Test
    void mapsStatusesToBadgeClasses() {
        assertEquals("ok", format.badge(DocumentStatus.completed));
        assertEquals("warn", format.badge(DocumentStatus.processing));
        assertEquals("bad", format.badge(JobStatus.failed));
        assertEquals("bad", format.badge("DOWN"));
        assertEquals("ok", format.badge("UP"));
        assertEquals("muted", format.badge("khác"));
    }

    @Test
    void helpers() {
        assertEquals("12345678", format.shortId(UUID.fromString("12345678-1234-1234-1234-123456789abc")));
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("a", 1);
        context.put("b", "x");
        assertEquals("a=1, b=x", format.context(context));
        assertEquals("", format.context(Map.of()));
        assertEquals("—", format.orDash("  "));
        assertEquals("v", format.orDash("v"));
    }
}
