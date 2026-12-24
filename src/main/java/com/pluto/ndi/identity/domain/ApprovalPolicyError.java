package com.pluto.ndi.identity.domain;

import com.pluto.ndi.shared.web.ErrorCode;
import org.springframework.http.HttpStatus;

public enum ApprovalPolicyError implements ErrorCode {
    FORBIDDEN(HttpStatus.FORBIDDEN, "APPROVAL_POLICY_FORBIDDEN", "仅系统管理员有权查看或修改审批规则"),
    VERSION_CONFLICT(HttpStatus.CONFLICT, "VERSION_CONFLICT", "审批规则已被其他操作修改，请刷新后重试"),
    ACCOUNT_DISABLED(HttpStatus.BAD_REQUEST, "APPROVAL_POLICY_ACCOUNT_DISABLED", "指定的审批人账号已停用，请重新选择启用账号"),
    ACCOUNT_NOT_FOUND(HttpStatus.BAD_REQUEST, "APPROVAL_POLICY_ACCOUNT_NOT_FOUND", "指定的审批人账号不存在"),
    TARGET_REQUIRED(HttpStatus.BAD_REQUEST, "APPROVAL_POLICY_TARGET_REQUIRED", "需审批规则必须至少配置一个审批角色或账号"),
    SYSTEM_ADMIN_LOCKED(HttpStatus.BAD_REQUEST, "APPROVAL_POLICY_SYSTEM_ADMIN_LOCKED", "系统管理员发起的操作固定为免审直通，不可修改"),
    INVALID_RULES(HttpStatus.BAD_REQUEST, "APPROVAL_POLICY_INVALID", "审批规则配置不完整或包含无效项");

    private final HttpStatus status;
    private final String code;
    private final String message;

    ApprovalPolicyError(HttpStatus status, String code, String message) {
        this.status = status;
        this.code = code;
        this.message = message;
    }

    @Override
    public HttpStatus status() {
        return status;
    }

    @Override
    public String code() {
        return code;
    }

    @Override
    public String title() {
        return message;
    }

    @Override
    public String message() {
        return message;
    }
}
