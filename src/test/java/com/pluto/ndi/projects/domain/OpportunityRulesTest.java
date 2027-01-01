package com.pluto.ndi.projects.domain;

import com.pluto.ndi.identity.domain.RolePermissionKey;
import org.junit.jupiter.api.Test;
import java.util.List;

import static org.assertj.core.api.Assertions.*;

class OpportunityRulesTest {
    @Test void productIsOptionalButRetiredSteelEditionIsRejected() {
        assertThat(IndustryProduct.optional(null)).isNull();
        assertThat(IndustryProduct.optional("  ")).isNull();
        assertThat(IndustryProduct.optional(" 其他 ")).isEqualTo("其他");
        assertThatThrownBy(() -> IndustryProduct.optional(" 钢铁版 "))
                .isInstanceOfSatisfying(com.pluto.ndi.shared.web.BusinessException.class,
                        error -> assertThat(error.errorCode()).isEqualTo(ProjectErrorCode.INVALID_INDUSTRY_PRODUCT));
    }

    @Test void onlyBiddingCanBeReachedByOrdinaryAdvancement() {
        assertThat(ProjectStage.SOLUTION_EXCHANGE.nextStage()).isEqualTo(ProjectStage.BIDDING);
        assertThat(ProjectStage.BIDDING.nextStage()).isNull();
        assertThat(ProjectStage.SIGNED.nextStage()).isNull();
        assertThat(ProjectStage.SIGNED.matchesImportValue("签约")).isFalse();
    }

    @Test void reminderAndHistoricalRules() {
        assertThat(ProjectStage.CONVERTED.inactivityEnabled()).isFalse();
        assertThat(ProjectStage.TERMINATED.inactivityEnabled()).isFalse();
        assertThat(ProjectStage.LEGACY_SIGNED.inactivityEnabled()).isTrue();
        assertThat(ProjectStage.BIDDING.isBefore(ProjectStage.LEGACY_SIGNED)).isTrue();
        assertThat(ProjectStage.SIGNED.isBefore(ProjectStage.CONVERTED)).isFalse();
        var oldJob = new com.pluto.ndi.projects.service.ProjectQuery(null, null, ProjectStage.COLLECTION,
                null, null, null, true);
        assertThat(oldJob.resumeExport().stages()).containsExactly(ProjectStage.LEGACY_SIGNED);
        assertThat(oldJob.stages()).containsExactly(ProjectStage.COLLECTION);
    }

    @Test void permissionsAreIndependentFromFormalProjects() {
        var keys = List.of("cockpit.projects:view", "opportunities:edit", "opportunities:view");
        assertThat(RolePermissionKey.validate(keys)).containsExactlyElementsOf(keys);
        assertThat(RolePermissionKey.validate(List.of("projects:view"))).containsExactly("projects:view");
        assertThatThrownBy(() -> RolePermissionKey.validate(List.of("opportunities:view", "projects:edit")))
                .isInstanceOf(RuntimeException.class);
        assertThatThrownBy(() -> RolePermissionKey.validate(List.of("opportunities:edit"))).isInstanceOf(RuntimeException.class);
    }
}
