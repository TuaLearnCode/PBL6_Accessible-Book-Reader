package com.pbl6.reading.controller.web;

import com.pbl6.reading.dto.PageResponse;
import java.util.Map;
import org.springframework.web.util.UriComponentsBuilder;

/** Thông tin phân trang cho template; base kết thúc bằng "page=" để ghép số trang. */
public record PageNav(int page, int totalPages, long totalElements, boolean first, boolean last, String base) {
    public static PageNav of(PageResponse<?> response, String path, Map<String, ?> params) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromPath(path);
        params.forEach((key, value) -> {
            if (value != null && !value.toString().isBlank()) {
                builder.queryParam(key, value);
            }
        });
        String base = builder.queryParam("page", "").build().encode().toUriString();
        return new PageNav(response.page(), response.totalPages(), response.totalElements(), response.page() == 0,
            response.last(), base);
    }

    public int humanPage() {
        return page + 1;
    }
}
