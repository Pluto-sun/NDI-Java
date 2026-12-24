package com.pluto.ndi.formal.dto;

import com.pluto.ndi.shared.web.*;
import org.springframework.http.HttpStatus;

public enum FormalError implements ErrorCode {
    COMPLETED_SOURCE(HttpStatus.CONFLICT, "计收完成的项目不能作为被合并方"),
    OVERFLOW(HttpStatus.CONFLICT, "合并后的计收金额超出可保存范围"),
    INVALID(HttpStatus.BAD_REQUEST, "请检查项目编号、名称、金额、来源省分与归属地市"),
    CONFLICT(HttpStatus.CONFLICT, "编号冲突、记录已变更或存在待审批申请，请刷新"),
    DENIED(HttpStatus.FORBIDDEN, "无正式项目操作权限"),
    MISSING(HttpStatus.NOT_FOUND, "正式项目或审批不存在");

    private final HttpStatus status;
    private final String message;
    FormalError(HttpStatus status, String message) { this.status = status; this.message = message; }
    public String code() { return "FORMAL_" + name(); }
    public HttpStatus status() { return status; }
    public String message() { return message; }
    public String title() { return message; }
    public BusinessException error() { return new BusinessException(this); }
}
