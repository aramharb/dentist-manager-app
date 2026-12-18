package com.example.demo.controller;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.example.demo.service.DuplicatePatientNumberException;
import com.example.demo.service.PatientNotFoundException;
import com.example.demo.service.MessagingAccessDeniedException;
import com.example.demo.service.BusinessRuleException;
import com.example.demo.service.TooManyRequestsException;
import com.example.demo.security.AuthenticationException;
import com.example.demo.exception.ResourceNotFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** A body that is not valid JSON for the request (wrong type, null number...): say so instead of a bare 400. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnreadable(HttpMessageNotReadableException exception) {
        log.warn("Unreadable request body: {}", exception.getMostSpecificCause().getMessage());
        return build(HttpStatus.BAD_REQUEST, "Unreadable request", List.of("The request could not be read: "
                + firstLine(exception.getMostSpecificCause().getMessage())));
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiErrorResponse> handleDatabase(DataAccessException exception) {
        log.error("Database error", exception);
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "Database error",
                List.of("The database refused the change. The server log has the details."));
    }

    private static String firstLine(String message) {
        if (message == null) return "unknown reason.";
        String line = message.lines().findFirst().orElse(message);
        return line.length() > 200 ? line.substring(0, 200) + "…" : line;
    }


    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleValidation(MethodArgumentNotValidException exception) {
        List<String> messages = exception.getBindingResult().getFieldErrors().stream()
                .map((error) -> error.getDefaultMessage())
                .toList();
        return build(HttpStatus.BAD_REQUEST, "Validation failed", messages);
    }

    @ExceptionHandler(PatientNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNotFound(PatientNotFoundException exception) {
        return build(HttpStatus.NOT_FOUND, "Not found", List.of(exception.getMessage()));
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleTreatmentNotFound(ResourceNotFoundException exception) {
        return build(HttpStatus.NOT_FOUND, "Not found", List.of(exception.getMessage()));
    }

    @ExceptionHandler(DuplicatePatientNumberException.class)
    public ResponseEntity<ApiErrorResponse> handleDuplicate(DuplicatePatientNumberException exception) {
        return build(HttpStatus.CONFLICT, "Duplicate patient number", List.of(exception.getMessage()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiErrorResponse> handleBadRequest(IllegalArgumentException exception) {
        return build(HttpStatus.BAD_REQUEST, "Bad request", List.of(exception.getMessage()));
    }

    @ExceptionHandler(MessagingAccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> handleMessagingAccessDenied(MessagingAccessDeniedException exception) {
        return build(HttpStatus.FORBIDDEN, "Forbidden", List.of(exception.getMessage()));
    }

    @ExceptionHandler(BusinessRuleException.class)
    public ResponseEntity<ApiErrorResponse> handleBusinessRule(BusinessRuleException exception) {
        return build(HttpStatus.CONFLICT, "Operation not allowed", List.of(exception.getMessage()));
    }

    @ExceptionHandler(TooManyRequestsException.class)
    public ResponseEntity<ApiErrorResponse> handleTooManyRequests(TooManyRequestsException exception) {
        return build(HttpStatus.TOO_MANY_REQUESTS, "Too many requests", List.of(exception.getMessage()));
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiErrorResponse> handleAuthentication(AuthenticationException exception) {
        return build(HttpStatus.UNAUTHORIZED, "Unauthorized", List.of(exception.getMessage()));
    }

    private ResponseEntity<ApiErrorResponse> build(HttpStatus status, String error, List<String> messages) {
        return ResponseEntity.status(status).body(new ApiErrorResponse(status.value(), error, messages));
    }
}
