package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pbl6.reading.dto.UpdateAccountStatusRequest;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.ReadingSessionRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

class AdminUserServiceTest {
    private final UUID admin = UUID.randomUUID();
    private ProfileRepository profiles;
    private DocumentRepository documents;
    private ReadingSessionRepository sessions;
    private ReadingSessionService readingSessions;
    private SystemLogWriter logWriter;
    private AdminUserService service;

    @BeforeEach
    void setUp() {
        profiles = mock(ProfileRepository.class);
        documents = mock(DocumentRepository.class);
        sessions = mock(ReadingSessionRepository.class);
        readingSessions = mock(ReadingSessionService.class);
        logWriter = mock(SystemLogWriter.class);
        service = new AdminUserService(profiles, documents, sessions, readingSessions, logWriter);
    }

    private Profile profile(UUID id, AppRole role, AccountStatus status, String email) {
        Profile profile = new Profile();
        profile.setId(id);
        profile.setRole(role);
        profile.setStatus(status);
        profile.setEmail(email);
        return profile;
    }

    @Test
    void locksAUserAndWritesAuditLog() {
        UUID target = UUID.randomUUID();
        Profile user = profile(target, AppRole.user, AccountStatus.active, "a@x.vn");
        when(profiles.findById(target)).thenReturn(Optional.of(user));

        var result = service.changeStatus(admin, target, new UpdateAccountStatusRequest(AccountStatus.locked, " vi phạm "));

        assertEquals(AccountStatus.locked, result.status());
        assertEquals(AccountStatus.locked, user.getStatus());
        verify(profiles).save(user);
        ArgumentCaptor<Map<String, Object>> context = ArgumentCaptor.forClass(Map.class);
        verify(logWriter).log(eq("warning"), eq("admin_account_status"), anyString(), eq(admin), context.capture());
        assertEquals("locked", context.getValue().get("newStatus"));
        assertEquals("active", context.getValue().get("previousStatus"));
        assertEquals("vi phạm", context.getValue().get("reason"));
    }

    @Test
    void reactivatesALockedUser() {
        UUID target = UUID.randomUUID();
        Profile user = profile(target, AppRole.user, AccountStatus.locked, "a@x.vn");
        when(profiles.findById(target)).thenReturn(Optional.of(user));

        service.changeStatus(admin, target, new UpdateAccountStatusRequest(AccountStatus.active, null));

        assertEquals(AccountStatus.active, user.getStatus());
        verify(logWriter).log(eq("warning"), eq("admin_account_status"), anyString(), eq(admin), anyMap());
    }

    @Test
    void sameStatusIsANoOp() {
        UUID target = UUID.randomUUID();
        when(profiles.findById(target)).thenReturn(Optional.of(profile(target, AppRole.user, AccountStatus.active, "a")));

        service.changeStatus(admin, target, new UpdateAccountStatusRequest(AccountStatus.active, null));

        verify(profiles, never()).save(any());
        verify(logWriter, never()).log(any(), any(), any(), any(), any());
    }

    @Test
    void adminCannotLockThemselves() {
        when(profiles.findById(admin)).thenReturn(Optional.of(profile(admin, AppRole.admin, AccountStatus.active, "me")));
        assertThrows(ConflictException.class,
            () -> service.changeStatus(admin, admin, new UpdateAccountStatusRequest(AccountStatus.locked, null)));
        verify(profiles, never()).save(any());
    }

    @Test
    void cannotLockTheLastActiveAdmin() {
        UUID other = UUID.randomUUID();
        when(profiles.findById(other)).thenReturn(Optional.of(profile(other, AppRole.admin, AccountStatus.active, "o")));
        when(profiles.countByRoleAndStatus(AppRole.admin, AccountStatus.active)).thenReturn(1L);
        assertThrows(ConflictException.class,
            () -> service.changeStatus(admin, other, new UpdateAccountStatusRequest(AccountStatus.locked, null)));
    }

    @Test
    void canLockAnotherAdminWhenOthersRemain() {
        UUID other = UUID.randomUUID();
        Profile second = profile(other, AppRole.admin, AccountStatus.active, "o");
        when(profiles.findById(other)).thenReturn(Optional.of(second));
        when(profiles.countByRoleAndStatus(AppRole.admin, AccountStatus.active)).thenReturn(2L);
        service.changeStatus(admin, other, new UpdateAccountStatusRequest(AccountStatus.locked, null));
        assertEquals(AccountStatus.locked, second.getStatus());
    }

    @Test
    void unknownUserIsNotFound() {
        when(profiles.findById(any())).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.get(UUID.randomUUID()));
        assertThrows(ResourceNotFoundException.class, () -> service.readingHistory(UUID.randomUUID()));
        assertThrows(ResourceNotFoundException.class,
            () -> service.changeStatus(admin, UUID.randomUUID(), new UpdateAccountStatusRequest(AccountStatus.locked, null)));
    }

    @Test
    void listAddsDocumentCounts() {
        UUID id = UUID.randomUUID();
        Profile user = profile(id, AppRole.user, AccountStatus.active, "a@x.vn");
        Page<Profile> page = new PageImpl<>(List.of(user));
        when(profiles.findAll(any(Specification.class), any(Pageable.class))).thenReturn(page);
        when(documents.countByOwners(any())).thenReturn(List.<Object[]>of(new Object[] {id, 3L}));

        var result = service.list(0, 20, null, null, null);

        assertEquals(1, result.content().size());
        assertEquals(3L, result.content().get(0).documentCount());
    }

    @Test
    void detailCombinesUsageStats() {
        UUID id = UUID.randomUUID();
        when(profiles.findById(id)).thenReturn(Optional.of(profile(id, AppRole.user, AccountStatus.active, "a")));
        when(documents.countByOwnerId(id)).thenReturn(4L);
        when(sessions.countByUserId(id)).thenReturn(6L);
        when(sessions.sumReadingSeconds(id)).thenReturn(900L);

        var detail = service.get(id);

        assertEquals(4L, detail.documentCount());
        assertEquals(6L, detail.readingSessionCount());
        assertEquals(900L, detail.readingSeconds());
    }
}
