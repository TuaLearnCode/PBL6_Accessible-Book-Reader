package com.pbl6.reading.integration.supabase;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Component
@Profile("connected")
public class HttpSupabaseAuthClient implements SupabaseAuthClient {
    private final RestClient client;
    private final String anonKey;

    public HttpSupabaseAuthClient(@Value("${security.supabase.issuer}") String authBaseUrl,
            @Value("${security.supabase.anon-key:}") String anonKey) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(10_000);
        this.client = RestClient.builder().baseUrl(authBaseUrl).requestFactory(factory).build();
        this.anonKey = anonKey == null ? "" : anonKey.trim();
    }

    @Override
    public boolean configured() {
        return !anonKey.isEmpty();
    }

    @Override
    @SuppressWarnings("unchecked")
    public String signIn(String email, String password) {
        try {
            Map<String, Object> body = client.post().uri("/token?grant_type=password")
                .header("apikey", anonKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("email", email, "password", password))
                .retrieve().body(Map.class);
            Object token = body == null ? null : body.get("access_token");
            if (!(token instanceof String value) || value.isBlank()) {
                throw new SupabaseAuthException("Supabase không trả về access token", null);
            }
            return value;
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (status == 400 || status == 401 || status == 422) {
                throw new InvalidCredentialsException("Sai email hoặc mật khẩu");
            }
            throw new SupabaseAuthException("Supabase Auth trả về HTTP " + status, exception);
        } catch (RestClientException exception) {
            throw new SupabaseAuthException("Không kết nối được Supabase Auth", exception);
        }
    }
}
