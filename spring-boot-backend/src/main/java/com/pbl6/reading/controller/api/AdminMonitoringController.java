package com.pbl6.reading.controller.api;

import com.pbl6.reading.dto.AdminJobResponse;
import com.pbl6.reading.dto.AdminLogResponse;
import com.pbl6.reading.dto.AiStatsResponse;
import com.pbl6.reading.dto.ApiResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.SystemStatusResponse;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.service.AdminMonitoringService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Admin: theo dõi xử lý AI và hệ thống (chỉ ROLE_ADMIN). */
@Validated
@RestController
@Profile("connected")
@RequestMapping("/api/v1/admin")
public class AdminMonitoringController {
    private final AdminMonitoringService service;

    public AdminMonitoringController(AdminMonitoringService service) {
        this.service = service;
    }

    /** Số tài liệu thành công/thất bại, thời gian xử lý, job bị treo trong N ngày gần đây. */
    @GetMapping("/ai/stats")
    public ApiResponse<AiStatsResponse> aiStats(@RequestParam(defaultValue = "7") @Min(1) @Max(90) int days) {
        return ApiResponse.of(service.aiStats(days));
    }

    /** Danh sách request xử lý AI (trạng thái, số lần thử, thời gian, lỗi, requestId). */
    @GetMapping("/ai/jobs")
    public ApiResponse<PageResponse<AdminJobResponse>> jobs(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
            @RequestParam(required = false) JobStatus status,
            @RequestParam(required = false) UUID documentId) {
        return ApiResponse.of(service.jobs(page, size, status, documentId));
    }

    /** Nhật ký hệ thống (system_logs), lọc theo mức, loại sự kiện, thời điểm và từ khóa trong nội dung. */
    @GetMapping("/logs")
    public ApiResponse<PageResponse<AdminLogResponse>> logs(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(200) int size,
            @RequestParam(required = false) @Pattern(regexp = "info|warning|error") String level,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant since,
            @RequestParam(required = false, name = "q") String query) {
        return ApiResponse.of(service.logs(page, size, level, eventType, since, query));
    }

    /** Tình trạng nhanh: AI service UP/DOWN, tài liệu đang xử lý, job treo, lỗi 24 giờ qua. */
    @GetMapping("/system/status")
    public ApiResponse<SystemStatusResponse> systemStatus() {
        return ApiResponse.of(service.systemStatus());
    }
}
