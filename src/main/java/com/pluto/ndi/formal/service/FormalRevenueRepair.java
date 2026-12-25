package com.pluto.ndi.formal.service;

import java.util.UUID;
import org.springframework.modulith.NamedInterface;

/** 同一事务中由计收域锁定并校验来源及待审状态，治理域复核异常后更新原始编号和匹配投影。 */
@NamedInterface("revenue-sync")
public interface FormalRevenueRepair {
    void checkRepairAccess(UUID actor,UUID id);
    void lockForRepair(UUID actor, UUID id);
    void fillNumbers(UUID id, String contractNo, String businessNo);
    void fillProvince(UUID id, UUID province);
}
