package com.pluto.ndi.revenue.dto;

public final class RevenueDeletion {
    private RevenueDeletion() {}

    public record Preview(String token, int total, long digital, long intelligent, long network) {}
    public record Result(int deleted) {}
    public record Match(String id, long version, String category, String pending, RevenueSyncRef ref) {}
}
