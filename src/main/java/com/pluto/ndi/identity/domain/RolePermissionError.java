package com.pluto.ndi.identity.domain;

import com.pluto.ndi.shared.web.ErrorCode;
import org.springframework.http.HttpStatus;

public enum RolePermissionError implements ErrorCode {
    FORBIDDEN(HttpStatus.FORBIDDEN, "当前角色没有该操作权限"),
    INVALID_KEY(HttpStatus.BAD_REQUEST, "包含未知、重复或不可配置的权限"),
    VIEW_REQUIRED(HttpStatus.BAD_REQUEST, "请先开启所属页面的访问权限"),
    ROLE_NOT_FOUND(HttpStatus.NOT_FOUND, "角色不存在"),
    VERSION_CONFLICT(HttpStatus.CONFLICT, "角色权限配置已变更，请核对后重试");

    private final HttpStatus status;
    private final String message;

    RolePermissionError(HttpStatus status, String message) {
        this.status = status;
        this.message = message;
    }

    @Override
    public HttpStatus status() { return status; }

    @Override
    public String code() { return "ROLE_PERMISSION_" + name(); }

    @Override
    public String title() { return message; }

    @Override
    public String message() { return message; }
}
