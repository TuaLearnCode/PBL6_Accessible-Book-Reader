package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.entity.enums.PageStatus;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.integration.ai.AiServiceException;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.SystemLogRepository;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AdminMonitoringServiceTest {
    private ProcessingJobRepository jobs;
    private DocumentRepository documents;
    private DocumentPageRepository pages;
    private SystemLogRepository logs;
    private ProfileRepository profiles;
    private AiClient ai;
    private AdminMonitoringService service;

    @BeforeEach
    void setUp() {
        jobs = mock(ProcessingJobRepository.class);
        documents = mock(DocumentRepository.class);
        pages = mock(DocumentPageRepository.class);
        logs = mock(SystemLogRepository.class);
        profiles = mock(ProfileRepository.class);
        ai = mock(AiClient.class);
        service = new AdminMonitoringService(jobs, documents, pages, logs, profiles, ai);
    }

    @Test
    void aggregatesAiStatsOverTheWindow() {
        when(documents.countByStatusSince(any(Instant.class))).thenReturn(List.of(
            new Object[] {DocumentStatus.completed, 6L}, new Object[] {DocumentStatus.partial, 2L},
            new Object[] {DocumentStatus.failed, 2L}, new Object[] {DocumentStatus.processing, 1L}));
        when(jobs.countByStatusSince(any(Instant.class))).thenReturn(List.of(
            new Object[] {JobStatus.completed, 8L}, new Object[] {JobStatus.failed, 2L},
            new Object[] {JobStatus.running, 1L}));
        when(jobs.avgDurationSince(any(Instant.class))).thenReturn(1234.5);
        when(jobs.maxDurationSince(any(Instant.class))).thenReturn(9000);
        when(jobs.countByStatusInAndCreatedAtBefore(any(Collection.class), any(Instant.class))).thenReturn(1L);
        when(pages.countByStatusSince(any(Instant.class))).thenReturn(List.of(
            new Object[] {PageStatus.completed, 40L}, new Object[] {PageStatus.failed, 3L},
            new Object[] {PageStatus.pending, 2L}, new Object[] {PageStatus.processing, 1L}));
        when(pages.avgProcessingMsSince(any(Instant.class))).thenReturn(800.0);

        var stats = service.aiStats(7);

        assertEquals(7, stats.days());
        assertEquals(11, stats.documents().total());
        assertEquals(6, stats.documents().completed());
        assertEquals(1, stats.documents().inProgress());
        assertEquals(0.6, stats.documents().successRate(), 1e-9); // 6 / (6 + 2 + 2)
        assertEquals(11, stats.jobs().total());
        assertEquals(2, stats.jobs().failed());
        assertEquals(1234.5, stats.jobs().avgDurationMs());
        assertEquals(9000, stats.jobs().maxDurationMs());
        assertEquals(1, stats.jobs().stuck());
        assertEquals(40, stats.pages().completed());
        assertEquals(3, stats.pages().failed());
        assertEquals(3, stats.pages().pending());
        assertEquals(800.0, stats.pages().avgProcessingMs());
    }

    @Test
    void emptyWindowHasNoSuccessRate() {
        // repository thật trả null khi không có dòng nào; Mockito mặc định trả 0.0 cho Double
        when(jobs.avgDurationSince(any(Instant.class))).thenReturn(null);
        when(jobs.maxDurationSince(any(Instant.class))).thenReturn(null);
        when(pages.avgProcessingMsSince(any(Instant.class))).thenReturn(null);
        var stats = service.aiStats(1);
        assertNull(stats.documents().successRate());
        assertEquals(0, stats.documents().total());
        assertEquals(0, stats.jobs().total());
        assertNull(stats.jobs().avgDurationMs());
        assertNull(stats.jobs().maxDurationMs());
        assertNull(stats.pages().avgProcessingMs());
    }

    @Test
    void systemStatusReportsAiServiceUpAndCounters() {
        when(ai.health()).thenReturn(true);
        when(profiles.count()).thenReturn(10L);
        when(profiles.countByStatus(AccountStatus.locked)).thenReturn(2L);
        when(documents.countByStatusIn(any(Collection.class))).thenReturn(3L);
        when(jobs.countByStatusAndCreatedAtAfter(any(JobStatus.class), any(Instant.class))).thenReturn(4L);
        when(logs.countByLevelAndCreatedAtAfter(org.mockito.ArgumentMatchers.eq("error"), any(Instant.class))).thenReturn(5L);
        when(logs.countByLevelAndCreatedAtAfter(org.mockito.ArgumentMatchers.eq("warning"), any(Instant.class))).thenReturn(6L);

        var status = service.systemStatus();

        assertEquals("UP", status.aiService());
        assertEquals(10, status.usersTotal());
        assertEquals(2, status.usersLocked());
        assertEquals(3, status.documentsInProgress());
        assertEquals(4, status.failedJobsLast24h());
        assertEquals(5, status.errorLogsLast24h());
        assertEquals(6, status.warningLogsLast24h());
    }

    @Test
    void systemStatusSurvivesAiServiceFailure() {
        when(ai.health()).thenThrow(new AiServiceException("không kết nối"));
        assertEquals("DOWN", service.systemStatus().aiService());
        org.mockito.Mockito.doReturn(false).when(ai).health();
        assertEquals("DOWN", service.systemStatus().aiService());
    }
}
