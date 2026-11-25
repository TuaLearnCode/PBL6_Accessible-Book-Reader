package com.pbl6.reading.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pbl6.reading.dto.VisionDescribeRequest;
import com.pbl6.reading.dto.VisionDescribeResponse;
import com.pbl6.reading.dto.VisionKind;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.integration.ai.AiServiceException;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class VisionServiceTest {
    private final AiClient aiClient = mock(AiClient.class);
    private final VisionService service = new VisionService(aiClient);
    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void forwardsImageToAiServiceAndReturnsDescription() {
        var expected = new VisionDescribeResponse("Biểu đồ cột tăng dần.", null, "Biểu đồ cột tăng dần.");
        when(aiClient.describeImage(VisionKind.chart, "aGVsbG8=")).thenReturn(expected);

        var result = service.describe(UUID.randomUUID(), new VisionDescribeRequest(VisionKind.chart, "aGVsbG8="));

        assertThat(result).isEqualTo(expected);
        verify(aiClient).describeImage(VisionKind.chart, "aGVsbG8=");
    }

    @Test
    void aiServiceFailurePropagatesAsAiServiceException() {
        when(aiClient.describeImage(VisionKind.figure, "eA==")).thenThrow(new AiServiceException("hết hạn mức"));
        assertThrows(AiServiceException.class,
            () -> service.describe(UUID.randomUUID(), new VisionDescribeRequest(VisionKind.figure, "eA==")));
    }

    @Test
    void validatesKindAndImage() {
        assertThat(validator.validate(new VisionDescribeRequest(null, "eA=="))).isNotEmpty();
        assertThat(validator.validate(new VisionDescribeRequest(VisionKind.table, " "))).isNotEmpty();
        assertThat(validator.validate(new VisionDescribeRequest(VisionKind.table, "x".repeat(2_900_001)))).isNotEmpty();
        assertThat(validator.validate(new VisionDescribeRequest(VisionKind.formula, "eA=="))).isEmpty();
    }

    @Test
    void responseJsonFromAiServiceDeserializes() throws Exception {
        // JSON đúng dạng camelCase mà ai-service (Pydantic) trả về.
        var json = "{\"text\":\"x^2\",\"latex\":\"x^2\",\"spokenText\":\"x bình phương\"}";
        var response = new ObjectMapper().readValue(json, VisionDescribeResponse.class);
        assertThat(response.spokenText()).isEqualTo("x bình phương");
        assertThat(response.latex()).isEqualTo("x^2");
    }
}
