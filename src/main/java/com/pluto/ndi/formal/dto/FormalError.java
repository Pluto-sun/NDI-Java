package com.pluto.ndi.formal.dto;

import com.pluto.ndi.shared.web.*;
import org.springframework.http.HttpStatus;

public enum FormalError implements ErrorCode {
    SUBSEQUENT_MERGE(HttpStatus.CONFLICT, "主项目已参与后续合并，请先按逆序撤销后续合并"),
    TARGET_MANUALLY_EDITED(HttpStatus.CONFLICT, "主项目合并后已被人工编辑，无法撤销"),
    COMPLETED_SOURCE(HttpStatus.CONFLICT, "计收完成的项目不能作为被合并方"),
    OVERFLOW(HttpStatus.CONFLICT, "合并后的计收金额超出可保存范围"),
    NUMBER_EXISTS(HttpStatus.CONFLICT, "合同编号已存在，请联系管理员处理"),
    NUMBER_PENDING(HttpStatus.CONFLICT, "合同编号已被待审批申请占用"),
    ALIAS_LOCKED(HttpStatus.CONFLICT, "该编号已被合并/补录锁定为历史别名，不可复用"),
    EMPTY_FILTER(HttpStatus.BAD_REQUEST, "请至少应用一个有效筛选条件"),
    INVALID_CONFIRMATION(HttpStatus.BAD_REQUEST, "请预检并输入确认删除"),
    INVALID_FILTER(HttpStatus.BAD_REQUEST, "查询条件无效"),
    PREVIEW_EXPIRED(HttpStatus.CONFLICT, "预检已失效或命中记录有变化，请重新预检"),
    INVALID(HttpStatus.BAD_REQUEST, "请检查项目编号、名称、金额、来源省分与归属地市"),
    CONFLICT(HttpStatus.CONFLICT, "编号冲突、记录已变更或存在待审批申请，请刷新"),
    DENIED(HttpStatus.FORBIDDEN, "无正式项目操作权限"),
    MISSING(HttpStatus.NOT_FOUND, "正式项目或审批不存在");

    private final HttpStatus status;
    private final String message;
    FormalError(HttpStatus status, String message) { this.status = status; this.message = message; }
    public String code() { return this==SUBSEQUENT_MERGE || this==TARGET_MANUALLY_EDITED ? name() : "FORMAL_" + name(); }
    public HttpStatus status() { return status; }
    public String message() { return message; }
    public String title() { return message; }
    public BusinessException error() { return new BusinessException(this); }
}
