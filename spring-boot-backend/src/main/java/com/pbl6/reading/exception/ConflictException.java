package com.pbl6.reading.exception;

/** Thao tác không thực hiện được vì trạng thái hiện tại của dữ liệu (HTTP 409). */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
