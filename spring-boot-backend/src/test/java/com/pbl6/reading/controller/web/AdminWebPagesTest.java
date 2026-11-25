package com.pbl6.reading.controller.web;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pbl6.reading.dto.AdminDocumentDetailResponse;
import com.pbl6.reading.dto.AdminDocumentResponse;
import com.pbl6.reading.dto.AdminJobResponse;
import com.pbl6.reading.dto.AdminLogResponse;
import com.pbl6.reading.dto.AdminUserDetailResponse;
import com.pbl6.reading.dto.AdminUserResponse;
import com.pbl6.reading.dto.AiStatsResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.PageSummaryResponse;
import com.pbl6.reading.dto.ProfileResponse;
import com.pbl6.reading.dto.ReadingHistoryItem;
import com.pbl6.reading.dto.SystemStatusResponse;
import com.pbl6.reading.dto.UpdateAccountStatusRequest;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.entity.enums.DocumentSource;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.entity.enums.ReadingStatus;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.security.AdminPrincipal;
import com.pbl6.reading.service.AdminDocumentService;
import com.pbl6.reading.service.AdminMonitoringService;
import com.pbl6.reading.service.AdminUserService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** Dựng thật các template Thymeleaf với service giả, để bắt lỗi template/binding sớm. */
@WebMvcTest(controllers = {AdminDashboardController.class, AdminUserWebController.class,
    AdminDocumentWebController.class, AdminMonitoringWebController.class})
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles("connected")
@Import(AdminFormat.class)
class AdminWebPagesTest {
    private final UUID adminId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final UUID documentId = UUID.randomUUID();
    private final Instant now = Instant.parse("2026-11-18T05:00:00Z");

    @Autowired MockMvc mvc;
    @MockBean AdminMonitoringService monitoring;
    @MockBean AdminUserService users;
    @MockBean AdminDocumentService documents;
    // SupabaseJwtAuthenticationConverter (một Converter) cũng được lát cắt WebMvc quét và cần repository này
    @MockBean com.pbl6.reading.repository.ProfileRepository profiles;

    private UsernamePasswordAuthenticationToken admin;

    @BeforeEach
    void authenticate() {
        admin = UsernamePasswordAuthenticationToken.authenticated(new AdminPrincipal(adminId, "root@x.vn"), null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(admin);
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private <T> PageResponse<T> page(List<T> content, int page, int totalPages) {
        return new PageResponse<>(content, page, 20, content.size() + page * 20L, totalPages, page + 1 >= totalPages);
    }

    private AdminDocumentResponse document(String title) {
        return new AdminDocumentResponse(documentId, title, DocumentSource.pdf, DocumentStatus.failed, 12, "scan",
            "OCR lỗi", userId, "a@x.vn", now, now);
    }

    private AdminJobResponse job() {
        return new AdminJobResponse(UUID.randomUUID(), documentId, "Bài giảng", null, "pdf_parse", JobStatus.failed, 1,
            1200, "Không kết nối AI", "req-123", now, now);
    }

    @Test
    void dashboardShowsStatusStatsAndRecentProblems() throws Exception {
        when(monitoring.systemStatus()).thenReturn(new SystemStatusResponse(now, "DOWN", 10, 2, 3, 1, 4, 5, 6));
        when(monitoring.aiStats(7)).thenReturn(new AiStatsResponse(7, now,
            new AiStatsResponse.Documents(10, 6, 2, 2, 0, 0.6), new AiStatsResponse.Jobs(10, 0, 0, 8, 2, 1500.0, 9000, 0),
            new AiStatsResponse.Pages(40, 3, 0, 800.0)));
        when(monitoring.jobs(0, 5, JobStatus.failed, null)).thenReturn(page(List.of(job()), 0, 1));
        when(monitoring.logs(0, 5, "error", null, null, null)).thenReturn(page(List.of(
            new AdminLogResponse(1L, "error", "document_processing", "Xử lý thất bại", null, null, Map.of(), now)), 0, 1));

        mvc.perform(get("/admin").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Tổng quan hệ thống")))
            .andExpect(content().string(containsString("root@x.vn")))
            .andExpect(content().string(containsString("DOWN")))
            .andExpect(content().string(containsString("60%")))
            .andExpect(content().string(containsString("1,5 giây")))
            .andExpect(content().string(containsString("Không kết nối AI")))
            .andExpect(content().string(containsString("req-123")))
            .andExpect(content().string(containsString("Xử lý thất bại")))
            .andExpect(content().string(containsString("18/11/2026 12:00")));
    }

    @Test
    void dashboardClampsTheDayWindow() throws Exception {
        when(monitoring.systemStatus()).thenReturn(new SystemStatusResponse(now, "UP", 0, 0, 0, 0, 0, 0, 0));
        when(monitoring.aiStats(90)).thenReturn(new AiStatsResponse(90, now,
            new AiStatsResponse.Documents(0, 0, 0, 0, 0, null), new AiStatsResponse.Jobs(0, 0, 0, 0, 0, null, null, 0),
            new AiStatsResponse.Pages(0, 0, 0, null)));
        when(monitoring.jobs(any(Integer.class), any(Integer.class), any(), any())).thenReturn(page(List.of(), 0, 1));
        when(monitoring.logs(any(Integer.class), any(Integer.class), any(), any(), any(), any())).thenReturn(page(List.of(), 0, 1));

        mvc.perform(get("/admin").param("days", "9999").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Không có job lỗi.")))
            .andExpect(content().string(containsString("Không có log lỗi.")));
        verify(monitoring).aiStats(90);
    }

    @Test
    void userListRendersRowsFiltersAndPagerKeepsFilters() throws Exception {
        var row = new AdminUserResponse(userId, "Nguyễn Văn A", "a@x.vn", AppRole.user, AccountStatus.locked,
            BigDecimal.ONE, now, 3);
        when(users.list(1, 20, AccountStatus.locked, null, "nguyen")).thenReturn(page(List.of(row), 1, 3));

        mvc.perform(get("/admin/users").param("status", "locked").param("q", "nguyen").param("page", "1").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Nguyễn Văn A")))
            .andExpect(content().string(containsString("Đã khóa")))
            .andExpect(content().string(containsString("/admin/users/" + userId)))
            .andExpect(content().string(containsString("status=locked")))
            .andExpect(content().string(containsString("q=nguyen&amp;page=2")))
            .andExpect(content().string(containsString("Trang <span>2</span> / <span>3</span>")));
    }

    @Test
    void userListTreatsEmptyFiltersAsNoFilter() throws Exception {
        when(users.list(0, 20, null, null, "")).thenReturn(page(List.of(), 0, 1));
        mvc.perform(get("/admin/users").param("status", "").param("role", "").param("q", "").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Không có người dùng phù hợp.")));
    }

    @Test
    void userDetailShowsAccountHistoryAndTheRightLockButton() throws Exception {
        var profile = new ProfileResponse(userId, "Nguyễn Văn A", "a@x.vn", AppRole.user, AccountStatus.active,
            BigDecimal.ONE, now, now);
        when(users.get(userId)).thenReturn(new AdminUserDetailResponse(profile, 3, 2, 5400, now));
        when(users.readingHistory(userId)).thenReturn(List.of(new ReadingHistoryItem(documentId, UUID.randomUUID(),
            "Sách A", DocumentStatus.completed, ReadingStatus.paused, 5, null, 2, 5400, now)));
        when(documents.list(0, 10, null, userId, null)).thenReturn(page(List.of(document("Bài giảng")), 0, 1));

        mvc.perform(get("/admin/users/{id}", userId).principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Khóa tài khoản")))
            .andExpect(content().string(not(containsString("Kích hoạt lại</button>"))))
            .andExpect(content().string(containsString("1 giờ 30 phút")))
            .andExpect(content().string(containsString("Sách A")))
            .andExpect(content().string(containsString("Bài giảng")))
            .andExpect(content().string(containsString("name=\"status\" value=\"locked\"")));
    }

    @Test
    void lockedUserDetailOffersReactivation() throws Exception {
        var profile = new ProfileResponse(userId, null, "a@x.vn", AppRole.user, AccountStatus.locked,
            BigDecimal.ONE, now, now);
        when(users.get(userId)).thenReturn(new AdminUserDetailResponse(profile, 0, 0, 0, null));
        when(users.readingHistory(userId)).thenReturn(List.of());
        when(documents.list(0, 10, null, userId, null)).thenReturn(page(List.of(), 0, 1));

        mvc.perform(get("/admin/users/{id}", userId).principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Kích hoạt lại")))
            .andExpect(content().string(containsString("name=\"status\" value=\"active\"")))
            .andExpect(content().string(containsString("Chưa có lịch sử đọc.")));
    }

    @Test
    void unknownUserShows404Page() throws Exception {
        when(users.get(userId)).thenThrow(new ResourceNotFoundException("Không tìm thấy người dùng"));
        mvc.perform(get("/admin/users/{id}", userId).principal(admin))
            .andExpect(status().isNotFound())
            .andExpect(content().string(containsString("Không tìm thấy người dùng")));
    }

    @Test
    void malformedIdShows400Page() throws Exception {
        mvc.perform(get("/admin/users/{id}", "khong-phai-uuid").principal(admin))
            .andExpect(status().isBadRequest())
            .andExpect(content().string(containsString("Yêu cầu không hợp lệ")));
    }

    @Test
    void lockingRedirectsBackWithFlashAndRecordsTheAdmin() throws Exception {
        mvc.perform(post("/admin/users/{id}/status", userId).param("status", "locked").param("reason", "  spam ")
                .principal(admin))
            .andExpect(status().is3xxRedirection())
            .andExpect(redirectedUrl("/admin/users/" + userId))
            .andExpect(flash().attribute("success", "Đã khóa tài khoản."));
        verify(users).changeStatus(eq(adminId), eq(userId), eq(new UpdateAccountStatusRequest(AccountStatus.locked, "  spam ")));
    }

    @Test
    void conflictsAreShownAsFlashErrors() throws Exception {
        doThrow(new ConflictException("Bạn không thể tự khóa tài khoản của chính mình"))
            .when(users).changeStatus(eq(adminId), eq(adminId), any());
        mvc.perform(post("/admin/users/{id}/status", adminId).param("status", "locked").principal(admin))
            .andExpect(status().is3xxRedirection())
            .andExpect(flash().attribute("error", "Bạn không thể tự khóa tài khoản của chính mình"));
    }

    @Test
    void documentListEscapesUserControlledText() throws Exception {
        when(documents.list(0, 20, null, null, null)).thenReturn(page(List.of(document("<script>alert(1)</script>")), 0, 1));
        mvc.perform(get("/admin/documents").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(not(containsString("<script>alert(1)"))))
            .andExpect(content().string(containsString("&lt;script&gt;alert(1)&lt;/script&gt;")))
            .andExpect(content().string(containsString("Thất bại")));
    }

    @Test
    void documentDetailShowsPagesJobsAndDeleteForm() throws Exception {
        when(documents.get(documentId)).thenReturn(new AdminDocumentDetailResponse(document("Bài giảng"),
            List.of(new PageSummaryResponse(UUID.randomUUID(), 1, PageStatus.failed, "Chưa cài OCR")), List.of(job())));

        mvc.perform(get("/admin/documents/{id}", documentId).principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Chưa cài OCR")))
            .andExpect(content().string(containsString("Không kết nối AI")))
            .andExpect(content().string(containsString("/admin/documents/" + documentId + "/delete")))
            .andExpect(content().string(containsString("data-confirm")))
            .andExpect(content().string(containsString("PDF scan")));
    }

    @Test
    void deleteRedirectsToListOrBackOnConflict() throws Exception {
        mvc.perform(post("/admin/documents/{id}/delete", documentId).principal(admin))
            .andExpect(redirectedUrl("/admin/documents"))
            .andExpect(flash().attribute("success", "Đã xóa tài liệu và dữ liệu liên quan."));
        verify(documents).delete(adminId, documentId);

        doThrow(new ConflictException("Tài liệu đang được xử lý")).when(documents).delete(adminId, documentId);
        mvc.perform(post("/admin/documents/{id}/delete", documentId).principal(admin))
            .andExpect(redirectedUrl("/admin/documents/" + documentId))
            .andExpect(flash().attribute("error", "Tài liệu đang được xử lý"));
    }

    @Test
    void jobsPageFiltersByStatus() throws Exception {
        when(monitoring.jobs(0, 20, JobStatus.failed, null)).thenReturn(page(List.of(job()), 0, 1));
        mvc.perform(get("/admin/ai/jobs").param("status", "failed").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Theo dõi xử lý AI")))
            .andExpect(content().string(containsString("1,2 giây")))
            .andExpect(content().string(containsString("req-123")));
    }

    @Test
    void logsPageSanitisesFiltersAndShowsContext() throws Exception {
        when(monitoring.logs(any(Integer.class), eq(20), eq(null), eq(null), any(), eq(null))).thenReturn(page(List.of(), 0, 1));
        when(monitoring.logs(0, 20, "error", "document_processing", null, "lỗi")).thenReturn(page(List.of(
            new AdminLogResponse(2L, "error", "document_processing", "Xử lý thất bại", adminId, "root@x.vn",
                Map.of("pagesFailed", 2), now)), 0, 1));

        mvc.perform(get("/admin/logs").param("level", "error").param("eventType", "document_processing")
                .param("q", "lỗi").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("pagesFailed=2")))
            .andExpect(content().string(containsString("root@x.vn")));

        // mức không hợp lệ bị bỏ qua thay vì làm hỏng truy vấn
        mvc.perform(get("/admin/logs").param("level", "hack").param("hours", "99999").principal(admin))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Không có log phù hợp.")));
    }
}
