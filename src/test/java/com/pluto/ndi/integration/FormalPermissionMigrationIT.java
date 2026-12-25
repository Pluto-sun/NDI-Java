package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

class FormalPermissionMigrationIT extends SharedMySqlIT {
    private static final List<String> ADDITIONS = List.of("GROUP_REVIEWER/projects:edit",
            "GROUP_REVIEWER/projects:delete", "SYSTEM_ADMIN/projects:create", "SYSTEM_ADMIN/projects:edit");

    @Test void onlyAddsFourDefaultsAndMissingGrants() {
        var source = source("formal_default_upgrade");
        var jdbc = new JdbcTemplate(source);
        migrate(source, "90");
        var defaults = defaults(jdbc);
        var grants = grants(jdbc);
        defaults.addAll(ADDITIONS);
        grants.addAll(ADDITIONS);
        migrate(source, "91");
        replay(source);
        assertThat(defaults(jdbc)).containsExactlyInAnyOrderElementsOf(defaults);
        assertThat(grants(jdbc)).containsExactlyInAnyOrderElementsOf(grants);
        assertThat(auditCount(jdbc)).isEqualTo(2);
    }

    @Test void preservesRevocationsAcrossRenameAndFormalRollout() {
        var source = source("formal_revoked_upgrade");
        var jdbc = new JdbcTemplate(source);
        migrate(source, "85");
        jdbc.update("""
                INSERT INTO identity_role_permission_grant VALUES
                ('GROUP_REVIEWER','projects:edit',UTC_TIMESTAMP(6))
                """);
        migrate(source, "90");
        jdbc.update("""
                INSERT INTO identity_role_permission_grant VALUES
                ('GROUP_REVIEWER','projects:delete',UTC_TIMESTAMP(6))
                """);
        jdbc.update("""
                UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                WHERE role_code='SYSTEM_ADMIN' AND permission_key IN ('projects:view','projects:import')
                """);
        var before = grants(jdbc);
        migrate(source, "91");
        replay(source);
        assertThat(defaults(jdbc)).containsAll(ADDITIONS);
        assertThat(grants(jdbc)).containsExactlyInAnyOrderElementsOf(before);
        assertThat(auditCount(jdbc)).isZero();
    }

    private DriverManagerDataSource source(String name) {
        var db = isolatedDatabase(name);
        return new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
    }

    private void migrate(DriverManagerDataSource source, String version) {
        Flyway.configure().dataSource(source).target(version).load().migrate();
    }

    private void replay(DriverManagerDataSource source) {
        new ResourceDatabasePopulator(new ClassPathResource(
                "db/migration/V91__formal_project_role_permissions.sql")).execute(source);
    }

    private List<String> defaults(JdbcTemplate jdbc) {
        return jdbc.queryForList("""
                SELECT CONCAT(role_code,'/',permission_key) FROM identity_role_permission_default
                """, String.class);
    }

    private List<String> grants(JdbcTemplate jdbc) {
        return jdbc.queryForList("""
                SELECT CONCAT(role_code,'/',permission_key,IFNULL(deleted_at,''))
                FROM identity_role_permission_grant
                """, String.class);
    }

    private int auditCount(JdbcTemplate jdbc) {
        return auditCount(jdbc, "V91");
    }

    private int auditCount(JdbcTemplate jdbc, String migration) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE resource_type='ROLE_PERMISSION_CONFIG'
                AND event_type='MIGRATED' AND detail->>'$.migration'=?
                """, Integer.class, migration);
    }

    @Nested
    class FormalSubpagePermissionsV99 {
        @Test
        void backfillsDefaultsAndGrantsIdempotentlyWithAudit() {
            var source = source("formal_v99_default_upgrade");
            var jdbc = new JdbcTemplate(source);
            migrate(source, "98");

            var viewDefaultRoles = jdbc.queryForList("""
                    SELECT DISTINCT role_code FROM identity_role_permission_default
                    WHERE permission_key='projects:view'
                    """, String.class);
            var editDefaultRoles = jdbc.queryForList("""
                    SELECT DISTINCT role_code FROM identity_role_permission_default
                    WHERE permission_key='projects:edit'
                    """, String.class);
            var viewGrantRoles = jdbc.queryForList("""
                    SELECT DISTINCT role_code FROM identity_role_permission_grant
                    WHERE permission_key='projects:view' AND deleted_at IS NULL
                    """, String.class);
            var editGrantRoles = jdbc.queryForList("""
                    SELECT DISTINCT role_code FROM identity_role_permission_grant
                    WHERE permission_key='projects:edit' AND deleted_at IS NULL
                    """, String.class);

            var expectedDefaults = new ArrayList<>(defaults(jdbc));
            for (String role : viewDefaultRoles) {
                expectedDefaults.add(role + "/projects.merges:view");
                expectedDefaults.add(role + "/projects.governance:view");
            }
            for (String role : editDefaultRoles) {
                expectedDefaults.add(role + "/projects.merges:edit");
                expectedDefaults.add(role + "/projects.governance:edit");
            }

            var expectedGrants = new ArrayList<>(grants(jdbc));
            for (String role : viewGrantRoles) {
                expectedGrants.add(role + "/projects.merges:view");
                expectedGrants.add(role + "/projects.governance:view");
            }
            for (String role : editGrantRoles) {
                if (viewGrantRoles.contains(role)) {
                    expectedGrants.add(role + "/projects.merges:edit");
                    expectedGrants.add(role + "/projects.governance:edit");
                }
            }

            migrate(source, "99");
            replayV99(source);

            assertThat(defaults(jdbc)).containsExactlyInAnyOrderElementsOf(expectedDefaults);
            assertThat(grants(jdbc)).containsExactlyInAnyOrderElementsOf(expectedGrants);
            assertThat(auditCount(jdbc, "V99")).isEqualTo(viewGrantRoles.size());
        }

        @Test
        void preservesExplicitRevocationsAndSkipsRolesWithoutFormalView() {
            var source = source("formal_v99_revoked_upgrade");
            var jdbc = new JdbcTemplate(source);
            migrate(source, "98");

            jdbc.update("""
                    UPDATE identity_role_permission_grant SET deleted_at=UTC_TIMESTAMP(6)
                    WHERE role_code='CITY_REPORTER' AND permission_key='projects:view'
                    """);
            jdbc.update("""
                    INSERT INTO identity_role_permission_grant (role_code, permission_key, deleted_at)
                    VALUES
                        ('PROVINCE_REPORTER', 'projects.merges:edit', UTC_TIMESTAMP(6)),
                        ('GROUP_REVIEWER', 'projects.governance:view', UTC_TIMESTAMP(6))
                    """);

            migrate(source, "99");
            replayV99(source);

            assertThat(jdbc.queryForList("""
                    SELECT permission_key FROM identity_role_permission_grant
                    WHERE role_code='CITY_REPORTER'
                      AND (permission_key LIKE 'projects.merges:%' OR permission_key LIKE 'projects.governance:%')
                    """, String.class)).isEmpty();

            assertThat(jdbc.queryForList("""
                    SELECT permission_key FROM identity_role_permission_grant
                    WHERE role_code='PROVINCE_REPORTER' AND deleted_at IS NULL
                      AND (permission_key LIKE 'projects.merges:%' OR permission_key LIKE 'projects.governance:%')
                    """, String.class)).containsExactlyInAnyOrder(
                    "projects.merges:view",
                    "projects.governance:view",
                    "projects.governance:edit");

            assertThat(jdbc.queryForList("""
                    SELECT permission_key FROM identity_role_permission_grant
                    WHERE role_code='GROUP_REVIEWER' AND deleted_at IS NULL
                      AND (permission_key LIKE 'projects.merges:%' OR permission_key LIKE 'projects.governance:%')
                    """, String.class)).containsExactlyInAnyOrder(
                    "projects.merges:view",
                    "projects.merges:edit");
        }

        private void replayV99(DriverManagerDataSource source) {
            new ResourceDatabasePopulator(new ClassPathResource(
                    "db/migration/V99__formal_merges_and_governance_permissions.sql")).execute(source);
        }
    }
}
