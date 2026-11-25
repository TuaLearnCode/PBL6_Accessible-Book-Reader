package com.pbl6.reading.exception;

import com.pbl6.reading.dto.ApiError;
import com.pbl6.reading.dto.FieldViolation;
import com.pbl6.reading.integration.ai.AiServiceException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

@RestControllerAdvice(basePackages = "com.pbl6.reading.controller.api")
public class GlobalExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleBodyValidation(MethodArgumentNotValidException exception,
            HttpServletRequest request) {
        List<FieldViolation> errors = java.util.stream.Stream.concat(
                exception.getBindingResult().getFieldErrors().stream()
                    .map(error -> new FieldViolation(error.getField(), error.getDefaultMessage())),
                exception.getBindingResult().getGlobalErrors().stream()
                    .map(error -> new FieldViolation(error.getObjectName(), error.getDefaultMessage())))
            .toList();
        return error(HttpStatus.BAD_REQUEST,
            ApiError.validation(400, "Dữ liệu đầu vào không hợp lệ", request.getRequestURI(), errors));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<ApiError> handleParameterValidation(ConstraintViolationException exception,
            HttpServletRequest request) {
        List<FieldViolation> errors = exception.getConstraintViolations().stream()
            .map(error -> new FieldViolation(error.getPropertyPath().toString(), error.getMessage()))
            .toList();
        return error(HttpStatus.BAD_REQUEST,
            ApiError.validation(400, "Tham số không hợp lệ", request.getRequestURI(), errors));
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    ResponseEntity<ApiError> handleNotFound(ResourceNotFoundException exception, HttpServletRequest request) {
        return error(HttpStatus.NOT_FOUND,
            ApiError.of(404, "RESOURCE_NOT_FOUND", exception.getMessage(), request.getRequestURI()));
    }

    @ExceptionHandler(ConflictException.class)
    ResponseEntity<ApiError> handleConflictState(ConflictException exception, HttpServletRequest request) {
        return error(HttpStatus.CONFLICT,
            ApiError.of(409, "CONFLICT", exception.getMessage(), request.getRequestURI()));
    }

    @ExceptionHandler(InvalidUploadException.class)
    ResponseEntity<ApiError> handleInvalidUpload(InvalidUploadException exception, HttpServletRequest request) {
        return error(HttpStatus.BAD_REQUEST,
            ApiError.of(400, "INVALID_UPLOAD", exception.getMessage(), request.getRequestURI()));
    }

    @ExceptionHandler(AiServiceException.class)
    ResponseEntity<ApiError> handleAiService(AiServiceException exception, HttpServletRequest request) {
        log.error("AI service error", exception);
        return error(HttpStatus.BAD_GATEWAY,
            ApiError.of(502, "AI_SERVICE_ERROR", "Dịch vụ AI tạm thời không phản hồi", request.getRequestURI()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ApiError> handleUploadTooLarge(HttpServletRequest request) {
        return error(HttpStatus.PAYLOAD_TOO_LARGE,
            ApiError.of(413, "FILE_TOO_LARGE", "Tệp vượt quá dung lượng tối đa 20MB", request.getRequestURI()));
    }

    @ExceptionHandler({MissingServletRequestPartException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    ResponseEntity<ApiError> handleBadRequestParts(HttpServletRequest request) {
        return error(HttpStatus.BAD_REQUEST,
            ApiError.of(400, "INVALID_REQUEST", "Thiếu hoặc sai tham số tệp tải lên", request.getRequestURI()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiError> handleMalformedJson(HttpServletRequest request) {
        return error(HttpStatus.BAD_REQUEST,
            ApiError.of(400, "MALFORMED_JSON", "Nội dung JSON không hợp lệ", request.getRequestURI()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> handleConflict(DataIntegrityViolationException exception, HttpServletRequest request) {
        log.warn("Database constraint violation", exception);
        return error(HttpStatus.CONFLICT,
            ApiError.of(409, "DATA_CONFLICT", "Dữ liệu xung đột với ràng buộc hệ thống", request.getRequestURI()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> handleAccessDenied(HttpServletRequest request) {
        return error(HttpStatus.FORBIDDEN,
            ApiError.of(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này", request.getRequestURI()));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> handleUnexpected(Exception exception, HttpServletRequest request) {
        log.error("Unhandled API error", exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR,
            ApiError.of(500, "INTERNAL_ERROR", "Hệ thống gặp lỗi ngoài dự kiến", request.getRequestURI()));
    }

    private ResponseEntity<ApiError> error(HttpStatus status, ApiError body) {
        return ResponseEntity.status(status).body(body);
    }
}
