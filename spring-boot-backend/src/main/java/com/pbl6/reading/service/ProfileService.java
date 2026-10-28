package com.pbl6.reading.service;

import com.pbl6.reading.dto.PageResponse;
import com.pbl6.reading.dto.ProfileResponse;
import com.pbl6.reading.dto.UpdateProfileRequest;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.repository.ProfileRepository;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@org.springframework.context.annotation.Profile("connected")
public class ProfileService {
    private final ProfileRepository profileRepository;

    public ProfileService(ProfileRepository profileRepository) {
        this.profileRepository = profileRepository;
    }

    @Transactional(readOnly = true)
    public ProfileResponse getById(UUID id) {
        return toResponse(findById(id));
    }

    @Transactional
    public ProfileResponse update(UUID id, UpdateProfileRequest request) {
        Profile profile = findById(id);
        if (request.fullName() != null) {
            profile.setFullName(request.fullName().trim());
        }
        if (request.readingSpeed() != null) {
            profile.setReadingSpeed(request.readingSpeed());
        }
        return toResponse(profileRepository.save(profile));
    }

    @Transactional(readOnly = true)
    public PageResponse<ProfileResponse> findAll(int page, int size) {
        return PageResponse.from(profileRepository
            .findAll(PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")))
            .map(this::toResponse));
    }

    private Profile findById(UUID id) {
        return profileRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ người dùng"));
    }

    private ProfileResponse toResponse(Profile profile) {
        return new ProfileResponse(profile.getId(), profile.getFullName(), profile.getEmail(),
            profile.getRole(), profile.getStatus(), profile.getReadingSpeed(),
            profile.getCreatedAt(), profile.getUpdatedAt());
    }
}
