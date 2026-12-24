package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import com.pluto.ndi.formal.mapper.FormalRevenueSyncMapper;
import java.util.*;

/** null 表示从未确认，空集合表示曾确认但明细已全部移出。 */
public record AttributionBaseline(Map<UUID, UUID> retained, boolean conflict) {
    public static AttributionBaseline compare(UUID home, Map<UUID, UUID> confirmed, Map<UUID, UUID> current) {
        var retained = new HashMap<>(confirmed);
        retained.entrySet().retainAll(current.entrySet());
        boolean conflict = current.entrySet().stream().anyMatch(pair ->
                !home.equals(pair.getValue()) && !retained.entrySet().contains(pair));
        return new AttributionBaseline(Map.copyOf(retained), conflict);
    }

    static Map<UUID, UUID> pairs(List<RevenueSyncSourceRow> rows) {
        var result = new HashMap<UUID, UUID>();
        for (var row : rows) {
            if (row.attributionProvinceId() != null) result.put(row.entryId(), row.attributionProvinceId());
        }
        return result;
    }

    static boolean conflict(FormalRevenueSyncMapper mapper, UUID id, UUID home,
                            List<RevenueSyncSourceRow> rows, boolean original, boolean persist) {
        var baselines = mapper.confirmations(id, persist);
        boolean conflict = original;
        for (var entry : baselines.entrySet()) {
            UUID owner = entry.getKey();
            var current = owner.equals(id) ? rows : mapper.findMergeRevenue(owner,owner);
            var state = compare(home,entry.getValue(),pairs(current));
            if (persist && !entry.getValue().equals(state.retained())) mapper.retain(owner,state.retained());
            if (owner.equals(id)) conflict = state.conflict();
        }
        return conflict;
    }
}
