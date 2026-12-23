package com.pluto.ndi.testsupport;

import org.junit.jupiter.api.AfterAll;
import org.springframework.context.annotation.Import;

/** One MySQL process per failsafe JVM; schema-changing tests get dedicated databases. */
@Import(TestSchedulingConfiguration.class)
public abstract class SharedMySqlIT {
    protected static TestDatabase isolatedDatabase(String name) {
        return TestDatabase.create(name);
    }

    @AfterAll
    static void cleanupTransientSchemas() {
        TestDatabase.dropTransientSchemas();
    }
}
