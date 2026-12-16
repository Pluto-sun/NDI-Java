package com.pluto.ndi.capabilities;

import java.util.UUID;

/** Bulk deletion reuses the same scoped and locked domain operations as a single record. */
public interface CapabilityRecordDeletion {
    void deleteDevice(UUID actor, UUID id, long version);

    boolean deleteReviewUnlessPending(UUID actor, UUID id, long version);
}
