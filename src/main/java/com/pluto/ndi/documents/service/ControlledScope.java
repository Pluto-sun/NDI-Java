package com.pluto.ndi.documents.service;

import com.pluto.ndi.documents.domain.DocumentErrorCode;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.UUID;
import java.util.function.Function;

/** 业务断言须校验当前操作者、父记录状态，写时先锁父行，返回该记录的上传者。 */
public record ControlledScope(String type, UUID id, Function<UUID, UUID> authorize) {
    public static final String FEEDBACK_IMAGE = "FEEDBACK_IMAGE";

    UUID owner() {
        UUID owner = authorize.apply(id);
        if (owner == null) throw new BusinessException(DocumentErrorCode.NOT_FOUND);
        return owner;
    }
}
