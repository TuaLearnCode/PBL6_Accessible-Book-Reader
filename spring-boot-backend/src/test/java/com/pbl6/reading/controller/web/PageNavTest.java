package com.pbl6.reading.controller.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.pbl6.reading.dto.PageResponse;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PageNavTest {
    @Test
    void buildsEncodedBaseThatEndsWithPageParameter() {
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("status", "locked");
        params.put("q", "nguyễn văn");
        params.put("role", null);
        params.put("empty", "  ");
        var nav = PageNav.of(new PageResponse<>(List.of(), 1, 20, 45, 3, false), "/admin/users", params);

        assertEquals("/admin/users?status=locked&q=nguy%E1%BB%85n%20v%C4%83n&page=", nav.base());
        assertEquals(2, nav.humanPage());
        assertFalse(nav.first());
        assertFalse(nav.last());
        assertEquals(3, nav.totalPages());
    }

    @Test
    void firstAndLastFlags() {
        assertTrue(PageNav.of(new PageResponse<>(List.of(), 0, 20, 5, 1, true), "/admin/logs", Map.of()).first());
        assertEquals("/admin/logs?page=", PageNav.of(new PageResponse<>(List.of(), 0, 20, 5, 1, true), "/admin/logs", Map.of()).base());
    }
}
