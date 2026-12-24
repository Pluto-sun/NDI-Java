package com.pluto.ndi.formal.dto;

import java.math.BigDecimal;

/** 同一项目仅在归属冲突时按涉及省分展开。 */
public record FormalGewuRow(String id, String number, String provinceId, String provinceName,
        BigDecimal signed, BigDecimal recognized, boolean conflict, String conflictProvince) {}
