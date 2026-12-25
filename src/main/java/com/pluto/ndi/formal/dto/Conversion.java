package com.pluto.ndi.formal.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import jakarta.validation.constraints.*;

@org.springframework.modulith.NamedInterface("conversion")
public record Conversion(@NotNull Long version, UUID approverId, UUID evidenceDocumentId,
                         Instant stageOccurredAt, @Pattern(regexp="CONTRACT") String refType,
                         @NotBlank String refNo, @NotBlank @Size(max=200) String sourceOrg,
                         @NotBlank @Size(max=100) String sourceProvince, @NotNull BigDecimal contractAmount,
                         @NotNull Products products, Boolean bizNoFallback) {
    public Conversion(Long version, UUID approverId, UUID evidenceDocumentId, Instant stageOccurredAt,
                      String refType, String refNo, String sourceOrg, String sourceProvince,
                      BigDecimal contractAmount, Products products) {
        this(version,approverId,evidenceDocumentId,stageOccurredAt,refType,refNo,sourceOrg,sourceProvince,
                contractAmount,products,null);
    }
    public Conversion {
        refNo=RevenueReference.strip(refNo);
        if (bizNoFallback==null) bizNoFallback="BIZ".equals(refType);
        if (refType==null || "BIZ".equals(refType) && bizNoFallback) refType="CONTRACT";
    }

    public void validateSigning() {
        products.checkedTotal(contractAmount);
        RevenueReference.validateNumber(refType,refNo);
    }

    @org.springframework.modulith.NamedInterface("conversion")
    public record Source(UUID id, UUID province, UUID city, String name, String customer,
                         String need, String industry, String scenario, boolean benchmark) {}
    @org.springframework.modulith.NamedInterface("conversion")
    public record Result(String status, UUID approvalId) {}
}
