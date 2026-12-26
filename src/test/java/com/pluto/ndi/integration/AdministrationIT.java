package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.pluto.ndi.NdiApplication;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.NestedTestConfiguration;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Only the nested groups load Spring and reset application data, once per test.
 * Keep the session properties, reviewer clock and backup mock local to their groups. */
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class AdministrationIT extends SharedMySqlIT {

    @Nested
    @SpringBootTest(classes = NdiApplication.class)
    @Testcontainers(disabledWithoutDocker = true)
    class Application extends ApplicationMySqlIT {
        @Test
        void loadsApplicationContext() {
            assertThat(MYSQL.isRunning()).isTrue();
        }
    }

    @Nested
    class AccountsAndPermissions extends IdentityAdministrationScenarios {}

    @Nested
    class Sessions extends IdentitySessionScenarios {}

    @Nested
    class ReviewerScope extends ReviewerProvinceScopeScenarios {}

    @Nested
    class Backups extends BackupTaskScenarios {}
}
