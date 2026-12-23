package com.pluto.ndi.formal.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public record FormalWrite(
        @NotNull @Pattern(regexp="CONTRACT|BIZ") String refType, @NotBlank @Size(max=100) String refNo,
        @NotBlank @Size(max=200) String sourceOrg, @NotBlank @Size(max=100) String sourceProvince,
        @NotNull UUID provinceId, UUID cityId, @NotBlank @Size(max=200) String unifiedName, boolean confirmName,
        @Size(max=200) String contractName, @Size(max=200) String customerName, @Size(max=100) String owner,
        @Pattern(regexp="P0[1-9]") String industryCode, @Size(max=10000) String scenario,
        @Size(max=200) String signEntity, LocalDate signDate, @NotNull BigDecimal contractAmount,
        @NotNull Products products, String action, @Valid Target existing, Long version) {
    public record Target(@NotNull UUID id, @NotNull Long version) {}

    public FormalWrite {
        if (refNo != null) refNo = refNo.strip();
        if (unifiedName != null) unifiedName = unifiedName.strip();
    }

    public FormalWrite normalized(String source, String name, String contract, boolean locked) {
        return new FormalWrite(refType, refNo, sourceOrg, source, provinceId, cityId, name, locked, contract,
                customerName, owner, industryCode, scenario, signEntity, signDate, contractAmount,
                products, action, existing, version);
    }
}
