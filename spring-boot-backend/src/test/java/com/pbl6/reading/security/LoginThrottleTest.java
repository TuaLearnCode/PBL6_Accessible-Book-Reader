package com.pbl6.reading.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class LoginThrottleTest {
    private static final class MutableClock extends Clock {
        Instant now = Instant.parse("2026-11-18T00:00:00Z");

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @Test
    void blocksAfterTooManyFailuresAndRecoversAfterTheWindow() {
        MutableClock clock = new MutableClock();
        LoginThrottle throttle = new LoginThrottle(clock);
        for (int i = 0; i < LoginThrottle.MAX_FAILURES - 1; i++) {
            throttle.recordFailure("1.2.3.4");
            assertFalse(throttle.isBlocked("1.2.3.4"));
        }
        throttle.recordFailure("1.2.3.4");
        assertTrue(throttle.isBlocked("1.2.3.4"));
        assertFalse(throttle.isBlocked("9.9.9.9"));

        clock.now = clock.now.plus(LoginThrottle.WINDOW).plus(Duration.ofSeconds(1));
        assertFalse(throttle.isBlocked("1.2.3.4"));
    }

    @Test
    void resetClearsFailures() {
        LoginThrottle throttle = new LoginThrottle(new MutableClock());
        for (int i = 0; i < LoginThrottle.MAX_FAILURES; i++) {
            throttle.recordFailure("ip");
        }
        assertTrue(throttle.isBlocked("ip"));
        throttle.reset("ip");
        assertFalse(throttle.isBlocked("ip"));
    }
}
