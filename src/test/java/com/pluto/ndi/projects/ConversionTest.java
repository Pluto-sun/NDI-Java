package com.pluto.ndi.projects;

import com.pluto.ndi.identity.service.ProjectApprovalPermissions;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.formal.dto.Conversion;
import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.web.BusinessException;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import static org.assertj.core.api.Assertions.assertThat;

class ConversionTest {
    @Test
    void conversionKeepsStageApprovalEvenForCityInitiators() {
        for (var level : ProjectInitiatorLevel.values()) {
            assertThat(ProjectApprovalPermissions.operationType("CONVERSION", level)).isEqualTo(com.pluto.ndi.identity.dto.ApprovalOperationType.PROJECT_STAGE);
        }
    }

    @Test
    void signingChecksAmountPrecisionTotalAndReferenceType() {
        proposal("BIZ","10","0").validateSigning();
        proposal("CONTRACT","0.10","9.90").validateSigning();
        assertThatThrownBy(proposal("CONTRACT","10","0")::validateSigning).isInstanceOf(BusinessException.class);
        assertThatThrownBy(proposal("BIZ","0","1")::validateSigning).isInstanceOf(BusinessException.class);
        for (var value : new String[]{"0","-1","0.001","10.01"}) {
            assertThatThrownBy(proposal("BIZ", value,"0")::validateSigning).isInstanceOf(BusinessException.class);
        }
    }

    private Conversion proposal(String type,String network,String digital) {
        return new Conversion(0L,UUID.randomUUID(),null,null,type,"123","来源组织","来源省",BigDecimal.TEN,
                new Products(new BigDecimal(network),new BigDecimal(digital),null,null));
    }
}
