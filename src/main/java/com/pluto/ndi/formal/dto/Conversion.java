package com.pluto.ndi.formal.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import jakarta.validation.constraints.*;

@org.springframework.modulith.NamedInterface("conversion")
public record Conversion(@NotNull Long version, @NotNull UUID approverId, UUID evidenceDocumentId,
                         Instant stageOccurredAt, @NotNull @Pattern(regexp="CONTRACT|BIZ") String refType,
                         @NotBlank @Size(max=100) String refNo, @NotBlank @Size(max=200) String sourceOrg,
                         @NotBlank @Size(max=100) String sourceProvince, @NotNull BigDecimal contractAmount,
                         @NotNull Products products) {
    public Conversion {
        if (refNo != null) refNo = refNo.strip();
    }

    public void validateSigning() {
        products.checkedTotal(contractAmount);
        boolean networkOnly = products.total().compareTo(products.net5g()) == 0;
        if (!refType.equals(networkOnly ? "BIZ" : "CONTRACT")) throw FormalError.INVALID.error();
    }

    @org.springframework.modulith.NamedInterface("conversion")
    public record Source(UUID id, UUID province, UUID city, String name, String customer,
                         String need, String industry, String scenario, boolean benchmark) {}
    @org.springframework.modulith.NamedInterface("conversion")
    public record Result(String status, UUID approvalId) {}
}
