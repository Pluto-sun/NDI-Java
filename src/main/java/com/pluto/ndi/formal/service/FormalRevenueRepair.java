package com.pluto.ndi.formal.service;

import java.util.UUID;
import org.springframework.modulith.NamedInterface;

/** 同一事务中由计收域锁定并校验来源及待审状态，治理域复核异常后仅补一列。 */
@NamedInterface("revenue-sync")
public interface FormalRevenueRepair {
    void lockForRepair(UUID actor, UUID id);
    void fillBusinessNo(UUID id, String businessNo);
    void fillProvince(UUID id, UUID province);
}
