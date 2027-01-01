package com.pluto.ndi.capabilities.cockpit.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** 万悟驾驶舱只包含当前账号可读的记录，Token 单位为万。 */
public record WangwuOverview(String scope, Instant generatedAt, long agents, long components,
        BigDecimal tokenAmount, long customers, long provinces, List<Status> statuses,
        List<Stage> stages, List<Province> regions, List<Customer> customerTokens,
        List<Ranking> customerRanking, Quality quality, List<String> authorizedProvinces,
        int year, int currentMonth, List<Integer> availableYears, long deployments, long deployedProvinces) {
    public record Status(String name, long count) {}
    public record Stage(String name, long live, long completed, long developing, long unspecified) {}
    public record Province(UUID id, String name, String adcode, BigDecimal amount, long tokenRecords) {}
    public record Agent(UUID id, String name, String stage, BigDecimal amount, long tokenRecords) {}
    public record Customer(String name, long count, BigDecimal amount, List<Agent> agents) {}
    public record Ranking(String name, long count) {}
    public record Quality(long missingStatus, long missingStage, long missingCustomer, long pending,
            long agentsWithoutTokens) {}
}
