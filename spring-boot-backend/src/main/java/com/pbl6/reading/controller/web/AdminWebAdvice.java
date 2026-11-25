package com.pbl6.reading.controller.web;

import com.pbl6.reading.exception.ResourceNotFoundException;
import com.pbl6.reading.security.AdminPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.ModelAndView;

/** Dữ liệu chung và trang lỗi cho web Admin. */
@ControllerAdvice(basePackages = "com.pbl6.reading.controller.web")
@Profile("connected")
public class AdminWebAdvice {
    private static final Logger log = LoggerFactory.getLogger(AdminWebAdvice.class);

    @ModelAttribute("admin")
    public AdminPrincipal admin(Authentication authentication) {
        return principalOf(authentication);
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ModelAndView notFound(ResourceNotFoundException exception, Authentication authentication) {
        return error(HttpStatus.NOT_FOUND, "Không tìm thấy", exception.getMessage(), authentication);
    }

    @ExceptionHandler({MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class})
    public ModelAndView badRequest(Authentication authentication) {
        return error(HttpStatus.BAD_REQUEST, "Yêu cầu không hợp lệ", "Tham số trên đường dẫn không hợp lệ.",
            authentication);
    }

    @ExceptionHandler(Exception.class)
    public ModelAndView unexpected(Exception exception, Authentication authentication) {
        log.error("Lỗi trang Admin", exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "Lỗi hệ thống",
            "Hệ thống gặp lỗi ngoài dự kiến. Xem nhật ký máy chủ để biết chi tiết.", authentication);
    }

    private static ModelAndView error(HttpStatus status, String title, String message, Authentication authentication) {
        ModelAndView view = new ModelAndView("admin/error", status);
        view.addObject("title", title);
        view.addObject("message", message);
        view.addObject("admin", principalOf(authentication));
        view.addObject("nav", "");
        return view;
    }

    private static AdminPrincipal principalOf(Authentication authentication) {
        return authentication != null && authentication.getPrincipal() instanceof AdminPrincipal principal
            ? principal : null;
    }
}
