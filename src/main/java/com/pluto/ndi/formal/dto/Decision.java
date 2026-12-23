package com.pluto.ndi.formal.dto;

import jakarta.validation.constraints.*;

public record Decision(@NotNull Long version, @NotNull @Pattern(regexp="APPROVED|REJECTED") String decision,
                       @Size(max=2000) String opinion) {}
