package com.pbl6.reading.repository;

import com.pbl6.reading.entity.ProcessingJob;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProcessingJobRepository extends JpaRepository<ProcessingJob, UUID> {
}
