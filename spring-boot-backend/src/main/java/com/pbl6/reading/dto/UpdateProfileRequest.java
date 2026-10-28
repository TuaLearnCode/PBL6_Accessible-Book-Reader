package com.pbl6.reading.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record UpdateProfileRequest(
        @Size(max = 200, message = "Họ tên không được vượt quá 200 ký tự")
        @Pattern(regexp = ".*\\S.*", message = "Họ tên không được chỉ chứa khoảng trắng")
        String fullName,
        @DecimalMin(value = "0.50", message = "Tốc độ đọc phải từ 0.50")
        @DecimalMax(value = "3.00", message = "Tốc độ đọc không được vượt quá 3.00")
        BigDecimal readingSpeed) {
    @JsonIgnore
    @AssertTrue(message = "Cần cung cấp ít nhất một trường để cập nhật")
    public boolean isAnyFieldProvided() {
        return fullName != null || readingSpeed != null;
    }
}
