package com.pbl6.reading.repository;

import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface ProfileRepository extends JpaRepository<Profile, UUID>, JpaSpecificationExecutor<Profile> {
    long countByStatus(AccountStatus status);

    long countByRoleAndStatus(AppRole role, AccountStatus status);
}
