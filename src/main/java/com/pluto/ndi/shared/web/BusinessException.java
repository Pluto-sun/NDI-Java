package com.pluto.ndi.shared.web;

import java.util.Objects;

public class BusinessException extends RuntimeException {

    private final ErrorCode errorCode;
    private final java.util.Map<String,Object> properties;

    public BusinessException(ErrorCode errorCode) {
        this(errorCode, java.util.Map.of());
    }

    public java.util.Map<String,Object> properties() { return properties; }

    public BusinessException(ErrorCode errorCode, java.util.Map<String,Object> properties) {
        super(Objects.requireNonNull(errorCode, "errorCode must not be null").message());
        this.errorCode = errorCode;
        this.properties = java.util.Map.copyOf(properties);
    }

    public ErrorCode errorCode() {
        return errorCode;
    }
}
