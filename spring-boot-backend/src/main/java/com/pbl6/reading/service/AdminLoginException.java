package com.pbl6.reading.service;

/** Đăng nhập web Admin thất bại; message là câu hiển thị cho người dùng. */
public class AdminLoginException extends RuntimeException {
    public AdminLoginException(String message) {
        super(message);
    }
}
