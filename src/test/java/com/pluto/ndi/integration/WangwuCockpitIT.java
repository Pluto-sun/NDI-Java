package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import com.pluto.ndi.testsupport.TestDatabase;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper;
import com.pluto.ndi.capabilities.cockpit.service.WangwuCockpitService;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.*;
import java.time.Clock;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

@Testcontainers(disabledWithoutDocker=true)
class WangwuCockpitIT extends SharedMySqlIT {
    static final TestDatabase MYSQL = isolatedDatabase("wangwucockpitit_mysql");
    @Test void sqlAppliesNationalProvinceInterfaceAndCityScopesBeforeAggregatingTokens() {
        var source=new DriverManagerDataSource(MYSQL.getJdbcUrl(),MYSQL.getUsername(),MYSQL.getPassword());
        Flyway.configure().outOfOrder(true).dataSource(source).load().migrate();
        var jdbc=new JdbcTemplate(source);
        var gd=province(jdbc,"440000"); var jx=province(jdbc,"360000");
        var city=UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) LIMIT 1",String.class,gd.toString()));
        var live=insert(jdbc,gd,city,"AGENTS_LIVE",false);
        insert(jdbc,gd,null,"AGENTS_DEVELOPMENT",false);
        var deleted=insert(jdbc,gd,city,"AGENTS_LIVE",true);
        insert(jdbc,jx,null,"AGENTS_LIVE",false);
        for(var id:List.of(live,deleted)) {
            jdbc.update("INSERT INTO intelligence_token(id,agent_id,metric_month,amount) VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),'2026-10',12.3456),(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),'2026-11',0)",id.toString(),id.toString());
        }
        var json=new ObjectMapper(); var mapper=new WangwuCockpitMapper(new NamedParameterJdbcTemplate(source),json);
        var service=new WangwuCockpitService(null,mapper,new RegionAdcodeCatalog(json),Clock.systemUTC(), null);
        var nationwide=mapper.read(new ProjectDataScope(ProjectDataScope.Level.NATIONAL,null));
        assertThat(nationwide).hasSize(3);
        var national=service.aggregate("NATIONAL",nationwide,List.of("2026"));
        assertThat(national.agents()).isEqualTo(3);
        assertThat(national.tokenAmount()).isEqualByComparingTo("12.3456");
        var provinceRows=mapper.read(ProjectDataScope.provinces(Set.of(gd)));
        assertThat(provinceRows).hasSize(2);
        assertThat(provinceRows).allMatch(r->r.province().equals(gd));
        assertThat(mapper.read(ProjectDataScope.provinces(Set.of(gd,jx)))).hasSize(3);
        var cityRows=mapper.read(new ProjectDataScope(ProjectDataScope.Level.CITY,city));
        assertThat(cityRows).hasSize(1);
        assertThat(cityRows.getFirst().id()).isEqualTo(live);
        assertThat(cityRows.getFirst().usage().size()).isEqualTo(2);
    }
    UUID province(JdbcTemplate jdbc,String code) {
        return UUID.fromString(jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code=?",String.class,code));
    }
    UUID insert(JdbcTemplate jdbc,UUID p,UUID c,String kind,boolean deleted) {
        var id=UUID.randomUUID();
        jdbc.update("INSERT INTO intelligence_capability(id,kind,province_id,city_id,details,updated_at,deleted_at) VALUES(UUID_TO_BIN(?),?,UUID_TO_BIN(?),UUID_TO_BIN(?),JSON_OBJECT('最终客户名称','测试客户','上线月份','2026-01','智能体开发开始时间','2026-02'),NOW(6),?)",id.toString(),kind,p.toString(),c==null?null:c.toString(),deleted?java.sql.Timestamp.from(java.time.Instant.now()):null);
        return id;
    }
}
