package com.pbl6.reading.controller.web;

import com.pbl6.reading.dto.AdminJobResponse;
import com.pbl6.reading.dto.AdminLogResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.service.AdminMonitoringService;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Theo dõi xử lý AI (danh sách job) và nhật ký hệ thống. */
@Controller
@Profile("connected")
public class AdminMonitoringWebController {
    static final int PAGE_SIZE = 20;
    private static final Set<String> LEVELS = Set.of("info", "warning", "error");

    private final AdminMonitoringService monitoring;

    public AdminMonitoringWebController(AdminMonitoringService monitoring) {
        this.monitoring = monitoring;
    }

    @GetMapping("/admin/ai/jobs")
    public String jobs(@RequestParam(required = false) JobStatus status,
            @RequestParam(required = false) UUID documentId, @RequestParam(defaultValue = "0") int page,
            Model model) {
        PageResponse<AdminJobResponse> jobs = monitoring.jobs(Math.max(0, page), PAGE_SIZE, status, documentId);
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("status", status);
        params.put("documentId", documentId);
        model.addAttribute("nav", "jobs");
        model.addAttribute("jobs", jobs);
        model.addAttribute("pager", PageNav.of(jobs, "/admin/ai/jobs", params));
        model.addAttribute("status", status);
        model.addAttribute("documentId", documentId);
        model.addAttribute("statuses", JobStatus.values());
        return "admin/jobs";
    }

    /** hours: chỉ lấy log trong N giờ gần nhất (bỏ trống = tất cả). */
    @GetMapping("/admin/logs")
    public String logs(@RequestParam(required = false) String level, @RequestParam(required = false) String eventType,
            @RequestParam(required = false) Integer hours, @RequestParam(required = false, name = "q") String query,
            @RequestParam(defaultValue = "0") int page, Model model) {
        String safeLevel = level != null && LEVELS.contains(level) ? level : null;
        Integer safeHours = hours == null ? null : Math.min(24 * 30, Math.max(1, hours));
        Instant since = safeHours == null ? null : Instant.now().minus(safeHours, ChronoUnit.HOURS);
        PageResponse<AdminLogResponse> logs = monitoring.logs(Math.max(0, page), PAGE_SIZE, safeLevel,
            eventType == null || eventType.isBlank() ? null : eventType.trim(), since, query);
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("level", safeLevel);
        params.put("eventType", eventType);
        params.put("hours", safeHours);
        params.put("q", query);
        model.addAttribute("nav", "logs");
        model.addAttribute("logs", logs);
        model.addAttribute("pager", PageNav.of(logs, "/admin/logs", params));
        model.addAttribute("level", safeLevel);
        model.addAttribute("eventType", eventType);
        model.addAttribute("hours", safeHours);
        model.addAttribute("q", query);
        return "admin/logs";
    }
}
