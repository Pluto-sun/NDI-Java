package com.pluto.ndi.shared.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ListSortingTest {
    @Mock private JdbcTemplate jdbc;

    private ListSorting sorting;

    @BeforeEach
    void setUp() {
        sorting = new ListSorting(jdbc, new ObjectMapper());
    }

    @Test
    @SuppressWarnings("unchecked")
    void sqlReturnsNullsLastExpressionWithStableTieBreakerWhenAllowed() {
        when(jdbc.query(anyString(), any(RowMapper.class), eq("FORMAL_PROJECTS")))
                .thenReturn(List.of("[\"contractAmount\",\"pendingRevenue\"]"));

        assertThat(sorting.sql("FORMAL_PROJECTS", "contractAmount", "DESC", "p.updated_at DESC,p.id", "p.id"))
                .isEqualTo("(p.contract_amount IS NULL) ASC,p.contract_amount DESC,p.id ASC");
        assertThat(sorting.sql("FORMAL_PROJECTS", "pendingRevenue", "ASC", "p.updated_at DESC,p.id", "p.id"))
                .startsWith("(CASE WHEN p.net5g IS NULL")
                .endsWith(" ASC,p.id ASC");
    }

    @Test
    @SuppressWarnings("unchecked")
    void sqlDegradesSafelyToFallbackWhenRevokedOrUnallowedOrIllegal() {
        when(jdbc.query(anyString(), any(RowMapper.class), eq("FORMAL_PROJECTS")))
                .thenReturn(List.of("[\"contractAmount\"]"));

        String fallback = "p.updated_at DESC,p.id";
        // 未在管理员配置中放开（或已撤销）及 4A 不可排序例外列，在方向合法时均安全降级为默认排序
        assertThat(sorting.sql("FORMAL_PROJECTS", "unifiedName", "ASC", fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("FORMAL_PROJECTS", "scenario", "ASC", fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("FORMAL_PROJECTS", "fourProducts", "DESC", fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("PRODUCTION", "remark", "ASC", fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("PRODUCTION", "category", "DESC", fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("GEWU_DEVICE", "物模型 TDL", "ASC", fallback, "d.id")).isEqualTo(fallback);
        assertThat(sorting.sql("PROJECTS", "category", "ASC", fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("FORMAL_PROJECTS", null, null, fallback, "p.id")).isEqualTo(fallback);
        assertThat(sorting.sql("FORMAL_PROJECTS", "  ", "", fallback, "p.id")).isEqualTo(fallback);
        // 不在合法目录中的伪造/疑似注入字段、非法排序方向或残缺参数均显式 400 拒绝
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "nonExistentColumn", "ASC", fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "p.id; DROP TABLE formal_project;--", "ASC", fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "scenario", "INVALID", fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "scenario", null, fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "contractAmount", "ASC; DROP TABLE x", fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "contractAmount", null, fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", null, "ASC", fallback, "p.id"));
        assertInvalid(() -> sorting.sql("FORMAL_PROJECTS", "  ", "DESC", fallback, "p.id"));
    }

    private void assertInvalid(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).errorCode().status())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }
}
