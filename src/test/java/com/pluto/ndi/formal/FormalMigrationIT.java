package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

class FormalMigrationIT extends SharedMySqlIT {
    @Test void migratesFromPreSplitToSeparateLedgers() {
        var db = isolatedDatabase("formal_upgrade");
        for (String target : new String[]{"85","86","87"}) {
            var flyway = Flyway.configure().dataSource(db.getJdbcUrl(),db.getUsername(),db.getPassword())
                    .target(target).load();
            var result = flyway.migrate();
            if (!"85".equals(target)) {
                assertEquals(1,result.migrationsExecuted);
                assertEquals(target,flyway.info().current().getVersion().getVersion());
            }
        }
    }
}
