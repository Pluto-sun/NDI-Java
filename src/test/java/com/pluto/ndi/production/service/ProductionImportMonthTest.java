package com.pluto.ndi.production.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.organization.service.OrganizationLocation;
import com.pluto.ndi.production.domain.ProductionImport;
import com.pluto.ndi.production.mapper.ProductionImportMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.imports.ImportTaskStore.Stored;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;

class ProductionImportMonthTest {
    @Test
    void revisingOneMonthValidatesTheWholeDateAndKeepsOtherRowsReady() throws Exception {
        var actor = UUID.randomUUID();
        var province = UUID.randomUUID();
        var access = mock(ProductionAccessService.class);
        var scope = new ProjectDataScope(ProjectDataScope.Level.PROVINCE, province);
        when(access.importScope(actor)).thenReturn(new ProductionAccessService.Access(scope, true));
        var organizations = mock(OrganizationDirectory.class);
        when(organizations.findOptionalCityLocationByNames("广东", ""))
                .thenReturn(Optional.of(new OrganizationLocation(province, null)));
        var tasks = mock(ProductionImportMapper.class);
        var json = new ObjectMapper();
        var service = new ProductionImportService(access, mock(ProductionPlanService.class), tasks,
                null, organizations, json, Clock.systemUTC(), mock(AuditWriter.class));
        var cells = Map.of("省分", "广东", "地市", "", "项目名称", "项目甲", "接口人", "甲",
                "排产月份", "2025-12", ProductionImport.AMOUNTS.getFirst(), "1");
        var data = json.writeValueAsString(cells);
        var rows = List.of(new Row(2, "FAILED", "[]", null, data, 1, null),
                new Row(3, "READY", "[]", null, data, 1, null));
        var id = UUID.randomUUID();
        var batch = new Batch(id, "PREVIEWED", 2, 1, 1, 0, 0, null, rows);
        var task = new Task(UUID.randomUUID(), 1, 3, "test.xlsx", null,
                new Configuration("data", 1, Map.of()), List.of(), batch, Instant.EPOCH, List.of());
        when(tasks.find(actor)).thenReturn(Optional.of(new Stored(task, "", "", 0, "")));

        for (var input : List.of("2026-02-29", "2026/4/31", "202613")) {
            var result = service.revise(actor, id, 2, 1, Map.of("排产月份", input));
            assertThat(result.rows()).extracting(Row::status).containsExactly("FAILED", "READY");
            assertThat(result.rows().getFirst().errorsJson()).contains("排产月份");
        }
        for (var input : List.of("2024/2/29", "202402", "2024年2月")) {
            var result = service.revise(actor, id, 2, 1, Map.of("排产月份", input));
            assertThat(result.validRows()).isEqualTo(2);
            assertThat(result.rows().getFirst().sourceCellsJson()).contains("2024-02");
        }
    }
}
