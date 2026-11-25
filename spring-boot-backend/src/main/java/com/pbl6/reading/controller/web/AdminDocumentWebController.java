package com.pbl6.reading.controller.web;

import com.pbl6.reading.dto.AdminDocumentResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.security.AdminPrincipal;
import com.pbl6.reading.service.AdminDocumentService;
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

/** Quản lý tài liệu: danh sách, chi tiết xử lý và xóa dữ liệu. */
@Controller
@Profile("connected")
@RequestMapping("/admin/documents")
public class AdminDocumentWebController {
    private final AdminDocumentService documentService;

    public AdminDocumentWebController(AdminDocumentService documentService) {
        this.documentService = documentService;
    }

    @GetMapping
    public String list(@RequestParam(required = false) DocumentStatus status,
            @RequestParam(required = false) UUID ownerId, @RequestParam(required = false, name = "q") String query,
            @RequestParam(defaultValue = "0") int page, Model model) {
        PageResponse<AdminDocumentResponse> documents = documentService.list(Math.max(0, page),
            AdminMonitoringWebController.PAGE_SIZE, status, ownerId, query);
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("status", status);
        params.put("ownerId", ownerId);
        params.put("q", query);
        model.addAttribute("nav", "documents");
        model.addAttribute("documents", documents);
        model.addAttribute("pager", PageNav.of(documents, "/admin/documents", params));
        model.addAttribute("status", status);
        model.addAttribute("ownerId", ownerId);
        model.addAttribute("q", query);
        model.addAttribute("statuses", DocumentStatus.values());
        return "admin/documents";
    }

    @GetMapping("/{documentId}")
    public String detail(@PathVariable UUID documentId, Model model) {
        model.addAttribute("nav", "documents");
        model.addAttribute("detail", documentService.get(documentId));
        return "admin/document-detail";
    }

    @PostMapping("/{documentId}/delete")
    public String delete(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable UUID documentId,
            RedirectAttributes redirect) {
        try {
            documentService.delete(admin.id(), documentId);
            redirect.addFlashAttribute("success", "Đã xóa tài liệu và dữ liệu liên quan.");
            return "redirect:/admin/documents";
        } catch (ConflictException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
            return "redirect:/admin/documents/" + documentId;
        }
    }
}
