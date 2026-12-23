package com.pluto.ndi.formal.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;

public final class FormalBatch {
    private FormalBatch() {}
    public record Preview(UUID id, long version, List<PreviewRow> rows) {}
    public record PreviewRow(int rowNo, FormalWrite incoming, Map<String,Object> existing, List<String> errors) {}
    public record Choice(@Min(2) int rowNo, @NotNull @Pattern(regexp="OVERWRITE|SKIP") String action) {}
    public record Confirm(@NotNull Long version, @NotNull List<@NotNull @Valid Choice> decisions) {}
    public record Receipt(Confirm request, FormalData.Result result) {}
    public record Draft(List<PreviewRow> rows, Receipt receipt) {}
}
