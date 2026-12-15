package com.pluto.ndi.capabilities.review.service;

import com.pluto.ndi.capabilities.CapabilityRecordDeletion;
import com.pluto.ndi.capabilities.device.service.GewuDeviceService;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CapabilityRecordDeletionService implements CapabilityRecordDeletion {
    private final GewuDeviceService devices;
    private final AgentReviewService reviews;

    public CapabilityRecordDeletionService(GewuDeviceService devices, AgentReviewService reviews) {
        this.devices = devices;
        this.reviews = reviews;
    }

    @Override
    public void deleteDevice(UUID actor, UUID id, long version) {
        devices.delete(actor, id, version);
    }

    @Override
    public boolean deleteReviewUnlessPending(UUID actor, UUID id, long version) {
        return reviews.deleteDraftUnlessPending(actor, id, version);
    }
}
