package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers(disabledWithoutDocker = true)
class OpportunityMigrationIT extends SharedMySqlIT {
    @Test void upgradesExistingRowsWithoutRegrantingOrCopyingFormalRecords() {
        var db = isolatedDatabase("opportunity_migration");
        var source = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
        Flyway.configure().dataSource(source).target("84").load().migrate();
        var jdbc = new JdbcTemplate(source);
        var province = UUID.randomUUID().toString();
        var actor = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO organization_province VALUES(UUID_TO_BIN(?),?,'升级省',true)", province, province.replace("-", ""));
        jdbc.update("INSERT INTO identity_user_account(id,login_name,display_name,enabled) VALUES(UUID_TO_BIN(?),?,'测试',true)", actor, actor);
        for (var stage : List.of("SIGNED", "COLLECTION", "BIDDING")) {
            jdbc.update("""
                    INSERT INTO project_project(id,project_code,province_id,project_name,customer_name,
                        industry_code,customer_need,total_amount,current_stage_code,province_leader_user_id,
                        city_account_manager_name,version_no,created_by,created_at,updated_by,updated_at,
                        construction_content_raw,co_creation_benchmark,deleted_at)
                    VALUES(UUID_TO_BIN(UUID()),?,UUID_TO_BIN(?),?,'客户','P09','需求',100,?,UUID_TO_BIN(?),
                        '经理',0,UUID_TO_BIN(?),NOW(),UUID_TO_BIN(?),NOW(),'需求',true,IF(?='COLLECTION',NOW(),NULL))
                    """, stage, province, stage, stage, actor, actor, actor, stage);
        }
        jdbc.update("""
                INSERT INTO identity_user_session(id,user_id,token_hash,credential_version,created_at,expires_at,permission_snapshot)
                VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),'before_split',0,NOW(),NOW()+INTERVAL 1 DAY,JSON_ARRAY('projects:view'))
                """, actor);
        assertThat(jdbc.update("""
                UPDATE identity_role_permission_grant SET deleted_at=NOW()
                WHERE permission_key='projects:delete' AND role_code='SYSTEM_ADMIN'
                """)).isOne();
        var defaults = jdbc.queryForList("""
                SELECT role_code, REPLACE(permission_key, 'projects:', 'opportunities:') AS permission_key
                FROM identity_role_permission_default WHERE permission_key LIKE 'projects:%'
                ORDER BY role_code, permission_key
                """);
        var grants = jdbc.queryForList("""
                SELECT role_code, REPLACE(permission_key, 'projects:', 'opportunities:') AS permission_key, deleted_at
                FROM identity_role_permission_grant WHERE permission_key LIKE 'projects:%'
                ORDER BY role_code, permission_key
                """);
        Flyway.configure().dataSource(source).target("86").load().migrate();
        assertThat(jdbc.queryForList("""
                SELECT current_stage_code FROM project_project WHERE created_by=UUID_TO_BIN(?)
                AND co_creation_benchmark AND industry_product IS NULL
                """, String.class, actor)).containsExactlyInAnyOrder("LEGACY_SIGNED", "LEGACY_SIGNED", "BIDDING");
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_role_permission_grant
                WHERE role_code='SYSTEM_ADMIN' AND permission_key='opportunities:delete' AND deleted_at IS NOT NULL
                """, Integer.class)).isOne();
        assertThat(jdbc.queryForList("""
                SELECT role_code, permission_key FROM identity_role_permission_default
                WHERE permission_key LIKE 'opportunities:%' OR permission_key LIKE 'projects:%'
                ORDER BY role_code, permission_key
                """)).isEqualTo(defaults);
        assertThat(jdbc.queryForList("""
                SELECT role_code, permission_key, deleted_at FROM identity_role_permission_grant
                WHERE permission_key LIKE 'opportunities:%' OR permission_key LIKE 'projects:%'
                ORDER BY role_code, permission_key
                """)).isEqualTo(grants);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM identity_user_session WHERE revoked_at IS NOT NULL", Integer.class)).isOne();
    }
}
