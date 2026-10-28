package com.pbl6.reading.dto;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class UpdateProfileRequestTest {
    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void rejectsEmptyPatch() {
        assertThat(validator.validate(new UpdateProfileRequest(null, null))).isNotEmpty();
    }

    @Test
    void rejectsReadingSpeedOutsideSchemaRange() {
        assertThat(validator.validate(new UpdateProfileRequest(null, new BigDecimal("3.01")))).isNotEmpty();
    }

    @Test
    void acceptsValidPatch() {
        assertThat(validator.validate(new UpdateProfileRequest("Nguyễn Văn A", new BigDecimal("1.25")))).isEmpty();
    }
}
