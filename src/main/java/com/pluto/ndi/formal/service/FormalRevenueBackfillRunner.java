package com.pluto.ndi.formal.service;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** 应用启动时一次性幂等执行存量历史计收同步回填。 */
@Component
@ConditionalOnProperty(
        name = "ndi.formal.revenue-backfill.startup-enabled",
        havingValue = "true",
        matchIfMissing = true)
public class FormalRevenueBackfillRunner implements ApplicationRunner {

    private final FormalRevenueBackfillService backfillService;

    public FormalRevenueBackfillRunner(FormalRevenueBackfillService backfillService) {
        this.backfillService = backfillService;
    }

    @Override
    public void run(ApplicationArguments args) {
        backfillService.runStartupIfNeeded();
    }
}
