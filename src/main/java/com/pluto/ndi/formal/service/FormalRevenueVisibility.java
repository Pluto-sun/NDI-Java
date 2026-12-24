package com.pluto.ndi.formal.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.modulith.NamedInterface;

/** 计收域按实时来源权限筛选允许展示的明细，汇总仍按项目全量核算。 */
@NamedInterface("revenue-sync")
public interface FormalRevenueVisibility {
    Set<UUID> readableEntryIds(UUID actor, Set<UUID> ids);
}
