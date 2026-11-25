package com.pbl6.reading.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

class AdminAccountBootstrapTest {

    @Test
    void validatesEmailAndPasswordLength() {
        assertThat(AdminAccountBootstrap.validate("admin@vidu.com", "Admin123@")).isNull();
        assertThat(AdminAccountBootstrap.validate("khong-phai-email", "Admin123@")).contains("email");
        assertThat(AdminAccountBootstrap.validate("admin@vidu.com", "ngan")).contains("8");
    }

    @Test
    void doesNothingWithoutEnvironmentVariables() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        TransactionTemplate tx = mock(TransactionTemplate.class);
        new AdminAccountBootstrap(jdbc, tx, "", "").run(null);
        verifyNoInteractions(jdbc, tx);
    }

    @Test
    void skipsInvalidInputWithoutTouchingDatabase() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        TransactionTemplate tx = mock(TransactionTemplate.class);
        new AdminAccountBootstrap(jdbc, tx, "admin@vidu.com", "123").run(null);
        verifyNoInteractions(jdbc, tx);
    }
}
