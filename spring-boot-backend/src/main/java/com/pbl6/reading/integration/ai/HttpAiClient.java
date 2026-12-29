package com.pbl6.reading.integration.ai;

import com.pbl6.reading.dto.ModerationResponse;
import com.pbl6.reading.dto.VisionDescribeResponse;
import com.pbl6.reading.dto.VisionKind;
import com.pbl6.reading.dto.structured.PdfAnalysis;
import com.pbl6.reading.dto.structured.StructuredElement;
import com.pbl6.reading.dto.structured.StructuredPage;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
@Profile("connected")
public class HttpAiClient implements AiClient {
    private record Summary(String summary) {
    }

    private final RestClient client;

    public HttpAiClient(@Value("${app.ai.base-url}") String baseUrl,
            @Value("${app.ai.token:}") String token,
            @Value("${app.ai.read-timeout-ms:300000}") int readTimeoutMs) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(readTimeoutMs);
        RestClient.Builder builder = RestClient.builder().baseUrl(baseUrl).requestFactory(factory);
        if (token != null && !token.isBlank()) {
            builder.defaultHeader("X-Service-Token", token);
        }
        this.client = builder.build();
    }

    @Override
    public PdfAnalysis analyzePdf(String pdfRelativePath) {
        return call(() -> client.post().uri("/v1/pdf/analyze")
            .body(Map.of("pdfRelativePath", pdfRelativePath))
            .retrieve().body(PdfAnalysis.class));
    }

    @Override
    public StructuredPage processPdfPage(String pdfRelativePath, int pageNumber) {
        return call(() -> client.post().uri("/v1/pages/process")
            .body(Map.of("pdfRelativePath", pdfRelativePath, "pageNumber", pageNumber))
            .retrieve().body(StructuredPage.class));
    }

    @Override
    public String summarize(List<StructuredElement> elements) {
        Summary result = call(() -> client.post().uri("/v1/pages/summarize")
            .body(Map.of("elements", elements)).retrieve().body(Summary.class));
        return result == null ? null : result.summary();
    }

    @Override
    public VisionDescribeResponse describeImage(VisionKind kind, String imageBase64) {
        return call(() -> client.post().uri("/v1/vision/describe")
            .body(Map.of("kind", kind.name(), "imageBase64", imageBase64))
            .retrieve().body(VisionDescribeResponse.class));
    }

    @Override
    public ModerationResponse classifyTexts(List<String> texts) {
        return call(() -> client.post().uri("/v1/moderation/classify")
            .body(Map.of("texts", texts))
            .retrieve().body(ModerationResponse.class));
    }

    @Override
    public boolean health() {
        try {
            client.get().uri("/health").retrieve().toBodilessEntity();
            return true;
        } catch (RestClientException exception) {
            return false;
        }
    }

    private <T> T call(Supplier<T> request) {
        try {
            T result = request.get();
            if (result == null) {
                throw new AiServiceException("AI service trả về phản hồi rỗng");
            }
            return result;
        } catch (RestClientException exception) {
            throw new AiServiceException("Không gọi được AI service: " + exception.getMessage(), exception);
        }
    }
}
