package com.pluto.ndi.formal.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.pluto.ndi.formal.dto.FormalMerge.Entry;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueBackfillReport;
import jakarta.validation.constraints.*;
import java.util.*;

public final class FormalGovernance {
    private FormalGovernance() {}
    public record Business(String contractNo,String businessNo) {}
    public record Province(@NotNull UUID provinceId) {}
    public record Counts(int invalidBizNo, int missingProvince, int attributionConflict, int negativeNet) {}
    public record Skipped(@JsonUnwrapped Entry entry, String reasonCode, String reasonMessage) {}
    public record Issue(Map<String,Object> project, List<Entry> entries) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Overview(Counts counts, List<Skipped> invalidBizNo, List<Skipped> missingProvince,
                           List<Issue> attributionConflict, List<Issue> negativeNet, RevenueBackfillReport lastBackfill) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Sync(UUID entryId, Map<String,Object> project, boolean cleared) {}
}
