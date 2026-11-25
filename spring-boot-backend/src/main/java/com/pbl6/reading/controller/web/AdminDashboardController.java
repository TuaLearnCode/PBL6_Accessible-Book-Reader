package com.pbl6.reading.controller.web;

import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.service.AdminMonitoringService;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Tổng quan: tình trạng hệ thống, thống kê xử lý AI, job lỗi và log lỗi gần nhất. */
@Controller
@Profile("connected")
@RequestMapping("/admin")
public class AdminDashboardController {
    private final AdminMonitoringService monitoring;

    public AdminDashboardController(AdminMonitoringService monitoring) {
        this.monitoring = monitoring;
    }

    @GetMapping({"", "/"})
    public String dashboard(@RequestParam(defaultValue = "7") int days, Model model) {
        int window = Math.min(90, Math.max(1, days));
        model.addAttribute("nav", "dashboard");
        model.addAttribute("days", window);
        model.addAttribute("status", monitoring.systemStatus());
        model.addAttribute("stats", monitoring.aiStats(window));
        model.addAttribute("failedJobs", monitoring.jobs(0, 5, JobStatus.failed, null).content());
        model.addAttribute("errorLogs", monitoring.logs(0, 5, "error", null, null, null).content());
        return "admin/dashboard";
    }
}
