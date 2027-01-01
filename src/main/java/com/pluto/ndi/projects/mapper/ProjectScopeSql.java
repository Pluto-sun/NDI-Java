package com.pluto.ndi.projects.mapper;

import java.util.*;
import com.pluto.ndi.identity.service.ProjectDataScope;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

/** SQL 聚合与明细查询共用同一省市范围，空范围不得退化为全国。 */
public final class ProjectScopeSql {
    private ProjectScopeSql() { }

    public static String named(ProjectDataScope scope, String provinceColumn, String cityColumn,
            MapSqlParameterSource parameters) {
        String selected = "";
        if (scope.selectedProvince() != null) {
            parameters.addValue("selectedProvince", bytes(scope.selectedProvince()));
            selected = " AND " + provinceColumn + " = :selectedProvince ";
        }
        return selected + switch (scope.level()) {
            case NATIONAL -> "";
            case PROVINCE -> {
                parameters.addValue("scopeProvinces", scope.provinceIds().stream().sorted().map(ProjectScopeSql::bytes).toList());
                var provinces = provinceColumn + " IN (:scopeProvinces)";
                if (scope.additionalCity() == null) yield " AND " + provinces + " ";
                parameters.addValue("scopeAdditionalCityProvince", bytes(scope.additionalCityProvince()));
                parameters.addValue("scopeAdditionalCity", bytes(scope.additionalCity()));
                yield " AND (" + provinces + " OR (" + provinceColumn + " = :scopeAdditionalCityProvince AND "
                        + cityColumn + " = :scopeAdditionalCity)) ";
            }
            case CITY -> {
                parameters.addValue("scopeCity", bytes(scope.organizationId()));
                yield " AND " + cityColumn + " = :scopeCity ";
            }
        };
    }

    public static Positional positional(ProjectDataScope scope, String provinceColumn, String cityColumn) {
        var base = switch (scope.level()) {
            case NATIONAL -> new Positional("", List.of());
            case PROVINCE -> {
                var provinces = provinceColumn + " IN (" + String.join(",", Collections.nCopies(scope.provinceIds().size(), "?")) + ")";
                var arguments = new ArrayList<Object>();
                scope.provinceIds().stream().sorted().map(ProjectScopeSql::bytes).forEach(arguments::add);
                if (scope.additionalCity() == null) yield new Positional(" AND " + provinces + " ", arguments);
                arguments.add(bytes(scope.additionalCityProvince()));
                arguments.add(bytes(scope.additionalCity()));
                yield new Positional(" AND (" + provinces + " OR (" + provinceColumn + " = ? AND " + cityColumn + " = ?)) ", arguments);
            }
            case CITY -> new Positional(" AND " + cityColumn + " = ? ", Collections.singletonList(bytes(scope.organizationId())));
        };
        if (scope.selectedProvince() == null) return base;
        var bindings = new ArrayList<>(base.arguments());
        bindings.add(bytes(scope.selectedProvince()));
        return new Positional(base.sql() + " AND " + provinceColumn + " = ? ", bindings);
    }

    public static List<byte[]> binaryIds(List<UUID> ids) { return ids.stream().map(ProjectScopeSql::bytes).toList(); }

    private static byte[] bytes(UUID id) {
        return java.nio.ByteBuffer.allocate(16).putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits()).array();
    }
    public record Positional(String sql, List<Object> arguments) {
        public Object[] after(Object initial) {
            var result = new ArrayList<Object>(); result.add(initial); result.addAll(arguments); return result.toArray();
        }
    }
}
