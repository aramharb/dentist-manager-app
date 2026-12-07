package com.example.demo.exception;

public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException(String resource, Long id) {
        super(resource + " not found: " + id);
    }

    public ResourceNotFoundException(String resource, String key) {
        super(resource + " not found: " + key);
    }
}
