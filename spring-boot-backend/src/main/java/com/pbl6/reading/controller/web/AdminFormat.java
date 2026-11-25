package com.pbl6.reading.controller.web;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Định dạng hiển thị cho template Admin (dùng trong Thymeleaf: ${@adminFormat.time(x)}). */
@Component("adminFormat")
@Profile("connected")
public class AdminFormat {
    private static final String DASH = "—";
    private static final DateTimeFormatter TIME =
        DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private static final Map<String, String> LABELS = Map.ofEntries(
        Map.entry("uploaded", "Đã tải lên"), Map.entry("processing", "Đang xử lý"),
        Map.entry("completed", "Hoàn tất"), Map.entry("partial", "Một phần"), Map.entry("failed", "Thất bại"),
        Map.entry("queued", "Đang chờ"), Map.entry("running", "Đang chạy"), Map.entry("pending", "Chờ xử lý"),
        Map.entry("active", "Hoạt động"), Map.entry("locked", "Đã khóa"),
        Map.entry("user", "Người dùng"), Map.entry("admin", "Quản trị viên"),
        Map.entry("camera", "Ảnh chụp"), Map.entry("pdf", "PDF"),
        Map.entry("info", "Thông tin"), Map.entry("warning", "Cảnh báo"), Map.entry("error", "Lỗi"),
        Map.entry("reading", "Đang đọc"), Map.entry("paused", "Tạm dừng"),
        Map.entry("text_layer", "PDF có text"), Map.entry("scan", "PDF scan"), Map.entry("mixed", "Hỗn hợp"));

    public String time(Instant instant) {
        return instant == null ? DASH : TIME.format(instant);
    }

    /** Mili giây → "850 ms", "3,2 giây" hoặc "2 phút 5 giây". */
    public String duration(Number millis) {
        if (millis == null) {
            return DASH;
        }
        double ms = millis.doubleValue();
        if (ms < 1000) {
            return Math.round(ms) + " ms";
        }
        double seconds = ms / 1000.0;
        if (seconds < 60) {
            return String.format(java.util.Locale.forLanguageTag("vi"), "%.1f giây", seconds);
        }
        long total = Math.round(seconds);
        return (total / 60) + " phút " + (total % 60) + " giây";
    }

    /** Tổng thời gian đọc (giây). */
    public String readingTime(long seconds) {
        if (seconds < 60) {
            return "dưới 1 phút";
        }
        long minutes = seconds / 60;
        if (minutes < 60) {
            return minutes + " phút";
        }
        long rest = minutes % 60;
        return (minutes / 60) + " giờ" + (rest == 0 ? "" : " " + rest + " phút");
    }

    public String percent(Double ratio) {
        return ratio == null ? DASH : Math.round(ratio * 100) + "%";
    }

    /** Nhãn tiếng Việt cho enum/chuỗi trạng thái. */
    public String label(Object value) {
        if (value == null) {
            return DASH;
        }
        String key = value instanceof Enum<?> e ? e.name() : value.toString();
        return LABELS.getOrDefault(key, key);
    }

    /** Lớp CSS của huy hiệu trạng thái: ok / warn / bad / muted. */
    public String badge(Object value) {
        if (value == null) {
            return "muted";
        }
        return switch (value instanceof Enum<?> e ? e.name() : value.toString()) {
            case "completed", "active", "info", "UP" -> "ok";
            case "partial", "warning", "processing", "running", "queued", "pending", "uploaded", "reading" -> "warn";
            case "failed", "locked", "error", "DOWN" -> "bad";
            default -> "muted";
        };
    }

    public String shortId(UUID id) {
        return id == null ? DASH : id.toString().substring(0, 8);
    }

    public String context(Map<String, Object> context) {
        if (context == null || context.isEmpty()) {
            return "";
        }
        return context.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue())
            .collect(Collectors.joining(", "));
    }

    public String orDash(String value) {
        return value == null || value.isBlank() ? DASH : value;
    }
}
