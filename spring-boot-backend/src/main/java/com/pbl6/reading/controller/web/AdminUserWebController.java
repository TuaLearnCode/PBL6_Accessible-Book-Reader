package com.pbl6.reading.controller.web;

import com.pbl6.reading.dto.AdminUserResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.UpdateAccountStatusRequest;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.security.AdminPrincipal;
import com.pbl6.reading.service.AdminDocumentService;
import com.pbl6.reading.service.AdminUserService;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Quản lý người dùng: danh sách, chi tiết, khóa/kích hoạt lại, lịch sử đọc. */
@Controller
@Profile("connected")
@RequestMapping("/admin/users")
public class AdminUserWebController {
    private static final int PAGE_SIZE = AdminMonitoringWebController.PAGE_SIZE;

    private final AdminUserService userService;
    private final AdminDocumentService documentService;

    public AdminUserWebController(AdminUserService userService, AdminDocumentService documentService) {
        this.userService = userService;
        this.documentService = documentService;
    }

    @GetMapping
    public String list(@RequestParam(required = false) AccountStatus status, @RequestParam(required = false) AppRole role,
            @RequestParam(required = false, name = "q") String query, @RequestParam(defaultValue = "0") int page,
            Model model) {
        PageResponse<AdminUserResponse> users = userService.list(Math.max(0, page), PAGE_SIZE, status, role, query);
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("status", status);
        params.put("role", role);
        params.put("q", query);
        model.addAttribute("nav", "users");
        model.addAttribute("users", users);
        model.addAttribute("pager", PageNav.of(users, "/admin/users", params));
        model.addAttribute("status", status);
        model.addAttribute("role", role);
        model.addAttribute("q", query);
        model.addAttribute("statuses", AccountStatus.values());
        model.addAttribute("roles", AppRole.values());
        return "admin/users";
    }

    @GetMapping("/{userId}")
    public String detail(@PathVariable UUID userId, Model model) {
        model.addAttribute("nav", "users");
        model.addAttribute("detail", userService.get(userId));
        model.addAttribute("history", userService.readingHistory(userId));
        model.addAttribute("documents", documentService.list(0, 10, null, userId, null).content());
        return "admin/user-detail";
    }

    @PostMapping("/{userId}/status")
    public String changeStatus(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable UUID userId,
            @RequestParam AccountStatus status, @RequestParam(required = false) String reason,
            RedirectAttributes redirect) {
        try {
            userService.changeStatus(admin.id(), userId, new UpdateAccountStatusRequest(status,
                reason == null || reason.isBlank() ? null : reason.substring(0, Math.min(300, reason.length()))));
            redirect.addFlashAttribute("success", status == AccountStatus.locked
                ? "Đã khóa tài khoản." : "Đã kích hoạt lại tài khoản.");
        } catch (ConflictException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/admin/users/" + userId;
    }
}
