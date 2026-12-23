package com.pluto.ndi.projects.dto;

import com.pluto.ndi.shared.web.*;
import org.springframework.http.HttpStatus;

public enum AllocationError implements ErrorCode {
    INVALID(HttpStatus.BAD_REQUEST, "请检查是否重复选择对象或缺少版本号"),
    CONFLICT(HttpStatus.CONFLICT, "名称重复、记录已变更或存在待审批申请，请刷新"),
    DENIED(HttpStatus.FORBIDDEN, "无权执行此操作"),
    MISSING(HttpStatus.NOT_FOUND, "标杆对象或产品映射不存在");

    private final HttpStatus status;
    private final String message;
    AllocationError(HttpStatus status, String message) { this.status = status; this.message = message; }
    public String code() { return "ALLOCATION_" + name(); }
    public HttpStatus status() { return status; }
    public String message() { return message; }
    public String title() { return message; }
    public BusinessException error() { return new BusinessException(this); }
}
