package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class AdminSpecsTest {
    @Test
    void likeIsCaseInsensitiveAndTrimmed() {
        assertEquals("%nguyễn%", AdminSpecs.like("  NGUYỄN "));
    }

    @Test
    void likeNeutralisesWildcards() {
        assertEquals("%50\\%\\_a\\\\b%", AdminSpecs.like("50%_a\\b"));
    }

    @Test
    void hasTextIgnoresBlank() {
        assertFalse(AdminSpecs.hasText(null));
        assertFalse(AdminSpecs.hasText("   "));
        assertTrue(AdminSpecs.hasText("a"));
    }
}
