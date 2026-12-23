package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

class FormalMigrationIT extends SharedMySqlIT {
    @Test void migratesFromPreSplitToSeparateLedgers() {
        var db = isolatedDatabase("formal_upgrade");
        // V85 belongs to main and is absent on the pre-integration feature branch.
        String base=getClass().getResource("/db/migration/V85__revenue_amount_precision.sql")==null?"84":"85";
        for (String target : new String[]{base,"86","87","88"}) {
            var flyway = Flyway.configure().dataSource(db.getJdbcUrl(),db.getUsername(),db.getPassword())
                    .target(target).load();
            var result = flyway.migrate();
            if (!base.equals(target)) {
                assertEquals(1,result.migrationsExecuted);
                assertEquals(target,flyway.info().current().getVersion().getVersion());
            }
        }
    }
}
