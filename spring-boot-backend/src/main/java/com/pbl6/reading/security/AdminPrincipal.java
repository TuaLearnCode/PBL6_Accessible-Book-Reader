package com.pbl6.reading.security;

import java.security.Principal;
import java.util.UUID;

/** Quản trị viên đã đăng nhập vào web Admin (lưu trong session). getName() là id để Authentication.getName() dùng được. */
public record AdminPrincipal(UUID id, String email) implements Principal {
    @Override
    public String getName() {
        return id.toString();
    }
}
