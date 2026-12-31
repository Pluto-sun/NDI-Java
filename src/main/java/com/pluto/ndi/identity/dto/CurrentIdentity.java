package com.pluto.ndi.identity.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.pluto.ndi.identity.service.IdentityUserView;
import java.util.List;

public record CurrentIdentity(@JsonUnwrapped IdentityUserView account, List<String> permissions) {
    public CurrentIdentity {
        // 兼容迁移前创建的会话，保留快照中的其他权限及原顺序。
        permissions = permissions.stream().filter(key -> !key.startsWith("capability.gewu:")).toList();
    }
}
