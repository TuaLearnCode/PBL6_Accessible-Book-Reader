package com.pbl6.reading.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pbl6.reading.dto.ModerationRequest;
import com.pbl6.reading.dto.ModerationResponse;
import com.pbl6.reading.dto.ModerationResult;
import com.pbl6.reading.integration.ai.AiClient;
import com.pbl6.reading.integration.ai.AiServiceException;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ModerationServiceTest {
    private final AiClient aiClient = mock(AiClient.class);
    private final ModerationService service = new ModerationService(aiClient);
    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void forwardsTextsToAiServiceAndKeepsOrder() {
        var expected = new ModerationResponse(List.of(
            new ModerationResult("CLEAN", 0.97, false),
            new ModerationResult("HATE_SPEECH", 0.91, true)));
        when(aiClient.classifyTexts(List.of("một", "hai"))).thenReturn(expected);

        var result = service.classify(UUID.randomUUID(), new ModerationRequest(List.of("một", "hai")));

        assertThat(result).isEqualTo(expected);
        verify(aiClient).classifyTexts(List.of("một", "hai"));
    }

    @Test
    void aiServiceFailurePropagatesAsAiServiceException() {
        when(aiClient.classifyTexts(List.of("x"))).thenThrow(new AiServiceException("ai-service tắt"));
        assertThrows(AiServiceException.class,
            () -> service.classify(UUID.randomUUID(), new ModerationRequest(List.of("x"))));
    }

    @Test
    void validatesRequest() {
        assertThat(validator.validate(new ModerationRequest(null))).isNotEmpty();
        assertThat(validator.validate(new ModerationRequest(List.of()))).isNotEmpty();
        assertThat(validator.validate(new ModerationRequest(java.util.Collections.nCopies(201, "x")))).isNotEmpty();
        assertThat(validator.validate(new ModerationRequest(List.of("x".repeat(20_001))))).isNotEmpty();
        assertThat(validator.validate(new ModerationRequest(List.of("x".repeat(20_000))))).isEmpty();
    }

    @Test
    void responseJsonFromAiServiceDeserializes() throws Exception {
        // JSON đúng dạng camelCase mà ai-service (Pydantic) trả về.
        var json = "{\"results\":[{\"label\":\"SELF_HARM_CRISIS\",\"confidence\":0.9894,\"flagged\":true}]}";
        var response = new ObjectMapper().readValue(json, ModerationResponse.class);
        assertThat(response.results()).containsExactly(new ModerationResult("SELF_HARM_CRISIS", 0.9894, true));
    }
}
