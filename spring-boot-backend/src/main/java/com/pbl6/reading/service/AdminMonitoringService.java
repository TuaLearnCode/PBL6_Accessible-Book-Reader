package com.pbl6.reading.service;

import com.pbl6.reading.dto.AdminJobResponse;
import com.pbl6.reading.dto.AdminLogResponse;
import com.pbl6.reading.dto.AiStatsResponse;
import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.SystemStatusResponse;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.SystemLogRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Admin: theo dõi xử lý AI (thành công/thất bại, thời gian, request) và nhật ký/sự cố hệ thống. */
@Service
@Profile("connected")
public class AdminMonitoringService {
    /** Job queued/running quá lâu được coi là bị treo. */
    static final Duration STUCK_AFTER = Duration.ofMinutes(30);

    private final ProcessingJobRepository jobRepository;
    private final DocumentRepository documentRepository;
    private final DocumentPageRepository pageRepository;
    private final SystemLogRepository logRepository;
    private final ProfileRepository profileRepository;
    private final AiClient aiClient;

    public AdminMonitoringService(ProcessingJobRepository jobRepository, DocumentRepository documentRepository,
            DocumentPageRepository pageRepository, SystemLogRepository logRepository,
            ProfileRepository profileRepository, AiClient aiClient) {
        this.jobRepository = jobRepository;
        this.documentRepository = documentRepository;
        this.pageRepository = pageRepository;
        this.logRepository = logRepository;
        this.profileRepository = profileRepository;
        this.aiClient = aiClient;
    }

    @Transactional(readOnly = true)
    public AiStatsResponse aiStats(int days) {
        Instant now = Instant.now();
        Instant since = now.minus(days, ChronoUnit.DAYS);

        Map<DocumentStatus, Long> docs = new EnumMap<>(DocumentStatus.class);
        for (Object[] row : documentRepository.countByStatusSince(since)) {
            docs.put((DocumentStatus) row[0], (Long) row[1]);
        }
        long completed = docs.getOrDefault(DocumentStatus.completed, 0L);
        long partial = docs.getOrDefault(DocumentStatus.partial, 0L);
        long failed = docs.getOrDefault(DocumentStatus.failed, 0L);
        long inProgress = docs.getOrDefault(DocumentStatus.uploaded, 0L) + docs.getOrDefault(DocumentStatus.processing, 0L);
        long finished = completed + partial + failed;

        Map<JobStatus, Long> jobs = new EnumMap<>(JobStatus.class);
        for (Object[] row : jobRepository.countByStatusSince(since)) {
            jobs.put((JobStatus) row[0], (Long) row[1]);
        }

        Map<PageStatus, Long> pages = new EnumMap<>(PageStatus.class);
        for (Object[] row : pageRepository.countByStatusSince(since)) {
            pages.put((PageStatus) row[0], (Long) row[1]);
        }

        return new AiStatsResponse(days, since,
            new AiStatsResponse.Documents(docs.values().stream().mapToLong(Long::longValue).sum(), completed, partial,
                failed, inProgress, finished == 0 ? null : (double) completed / finished),
            new AiStatsResponse.Jobs(jobs.values().stream().mapToLong(Long::longValue).sum(),
                jobs.getOrDefault(JobStatus.queued, 0L), jobs.getOrDefault(JobStatus.running, 0L),
                jobs.getOrDefault(JobStatus.completed, 0L), jobs.getOrDefault(JobStatus.failed, 0L),
                jobRepository.avgDurationSince(since), jobRepository.maxDurationSince(since), stuckJobs(now)),
            new AiStatsResponse.Pages(pages.getOrDefault(PageStatus.completed, 0L),
                pages.getOrDefault(PageStatus.failed, 0L),
                pages.getOrDefault(PageStatus.pending, 0L) + pages.getOrDefault(PageStatus.processing, 0L),
                pageRepository.avgProcessingMsSince(since)));
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminJobResponse> jobs(int page, int size, JobStatus status, UUID documentId) {
        return PageResponse.from(jobRepository
            .findAll(AdminSpecs.jobs(status, documentId),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")))
            .map(AdminJobResponse::from));
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminLogResponse> logs(int page, int size, String level, String eventType, Instant since,
            String query) {
        return PageResponse.from(logRepository
            .findAll(AdminSpecs.logs(level, eventType, since, query),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")))
            .map(AdminLogResponse::from));
    }

    @Transactional(readOnly = true)
    public SystemStatusResponse systemStatus() {
        Instant now = Instant.now();
        Instant dayAgo = now.minus(1, ChronoUnit.DAYS);
        return new SystemStatusResponse(now, aiServiceStatus(), profileRepository.count(),
            profileRepository.countByStatus(AccountStatus.locked),
            documentRepository.countByStatusIn(Set.of(DocumentStatus.uploaded, DocumentStatus.processing)),
            stuckJobs(now), jobRepository.countByStatusAndCreatedAtAfter(JobStatus.failed, dayAgo),
            logRepository.countByLevelAndCreatedAtAfter(SystemLogWriter.ERROR, dayAgo),
            logRepository.countByLevelAndCreatedAtAfter(SystemLogWriter.WARNING, dayAgo));
    }

    private long stuckJobs(Instant now) {
        return jobRepository.countByStatusInAndCreatedAtBefore(List.of(JobStatus.queued, JobStatus.running),
            now.minus(STUCK_AFTER));
    }

    /** UP nếu AI service trả lời /health, ngược lại DOWN (không ném lỗi để trang theo dõi luôn xem được). */
    private String aiServiceStatus() {
        try {
            return aiClient.health() ? "UP" : "DOWN";
        } catch (RuntimeException exception) {
            return "DOWN";
        }
    }
}
