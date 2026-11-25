package com.pbl6.reading.service;

import com.pbl6.reading.dto.AdminUserDetailResponse;
import com.pbl6.reading.dto.AdminUserResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.ProfileResponse;
import com.pbl6.reading.dto.ReadingHistoryItem;
import com.pbl6.reading.dto.UpdateAccountStatusRequest;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.exception.ConflictException;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.ReadingSessionRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Admin: xem tài khoản, khóa/kích hoạt lại và xem lịch sử đọc của người dùng. */
@Service
@org.springframework.context.annotation.Profile("connected")
public class AdminUserService {
    private final ProfileRepository profileRepository;
    private final DocumentRepository documentRepository;
    private final ReadingSessionRepository sessionRepository;
    private final ReadingSessionService readingSessionService;
    private final SystemLogWriter logWriter;

    public AdminUserService(ProfileRepository profileRepository, DocumentRepository documentRepository,
            ReadingSessionRepository sessionRepository, ReadingSessionService readingSessionService,
            SystemLogWriter logWriter) {
        this.profileRepository = profileRepository;
        this.documentRepository = documentRepository;
        this.sessionRepository = sessionRepository;
        this.readingSessionService = readingSessionService;
        this.logWriter = logWriter;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminUserResponse> list(int page, int size, AccountStatus status, AppRole role, String query) {
        Page<Profile> profiles = profileRepository.findAll(AdminSpecs.profiles(status, role, query),
            PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")));
        Map<UUID, Long> documentCounts = new HashMap<>();
        List<UUID> ids = profiles.getContent().stream().map(Profile::getId).toList();
        if (!ids.isEmpty()) {
            for (Object[] row : documentRepository.countByOwners(ids)) {
                documentCounts.put((UUID) row[0], (Long) row[1]);
            }
        }
        return PageResponse.from(profiles.map(profile -> new AdminUserResponse(profile.getId(), profile.getFullName(),
            profile.getEmail(), profile.getRole(), profile.getStatus(), profile.getReadingSpeed(),
            profile.getCreatedAt(), documentCounts.getOrDefault(profile.getId(), 0L))));
    }

    @Transactional(readOnly = true)
    public AdminUserDetailResponse get(UUID userId) {
        Profile profile = find(userId);
        return new AdminUserDetailResponse(toProfileResponse(profile), documentRepository.countByOwnerId(userId),
            sessionRepository.countByUserId(userId), sessionRepository.sumReadingSeconds(userId),
            sessionRepository.lastAccessedAt(userId));
    }

    /**
     * Khóa hoặc kích hoạt lại tài khoản. Tài khoản bị khóa bị từ chối ở mỗi request (xem
     * SupabaseJwtAuthenticationConverter). Không cho Admin tự khóa mình hoặc khóa quản trị viên cuối cùng.
     */
    @Transactional
    public ProfileResponse changeStatus(UUID adminId, UUID userId, UpdateAccountStatusRequest request) {
        Profile target = find(userId);
        AccountStatus previous = target.getStatus();
        if (previous == request.status()) {
            return toProfileResponse(target);
        }
        if (request.status() == AccountStatus.locked) {
            if (adminId.equals(userId)) {
                throw new ConflictException("Bạn không thể tự khóa tài khoản của chính mình");
            }
            if (target.getRole() == AppRole.admin
                    && profileRepository.countByRoleAndStatus(AppRole.admin, AccountStatus.active) <= 1) {
                throw new ConflictException("Không thể khóa quản trị viên đang hoạt động cuối cùng");
            }
        }
        target.setStatus(request.status());
        profileRepository.save(target);

        Map<String, Object> context = new HashMap<>();
        context.put("targetUserId", userId.toString());
        context.put("previousStatus", previous.name());
        context.put("newStatus", request.status().name());
        if (request.reason() != null && !request.reason().isBlank()) {
            context.put("reason", request.reason().trim());
        }
        logWriter.log(SystemLogWriter.WARNING, "admin_account_status",
            (request.status() == AccountStatus.locked ? "Khóa" : "Kích hoạt lại") + " tài khoản "
                + (target.getEmail() == null ? userId : target.getEmail()),
            adminId, context);
        return toProfileResponse(target);
    }

    @Transactional(readOnly = true)
    public List<ReadingHistoryItem> readingHistory(UUID userId) {
        find(userId);
        return readingSessionService.history(userId);
    }

    private Profile find(UUID userId) {
        return profileRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
    }

    private static ProfileResponse toProfileResponse(Profile profile) {
        return new ProfileResponse(profile.getId(), profile.getFullName(), profile.getEmail(), profile.getRole(),
            profile.getStatus(), profile.getReadingSpeed(), profile.getCreatedAt(), profile.getUpdatedAt());
    }
}
