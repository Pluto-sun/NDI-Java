package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.organization.service.*;
import java.util.*;

final class AccountImportRules {
    static AdminAccountCommand parse(Map<String,String> cells, List<ProvinceOption> provinces,
            List<CityOption> cities, boolean emailRequired) {
        var roles = Arrays.stream(value(cells, "roleCodes").split("[,，、;；]", -1))
                .map(String::strip).map(AccountImportRules::role).toList();
        if (roles.contains(AccountRole.SYSTEM_ADMIN))
            throw new IllegalArgumentException("禁止批量导入系统管理员");
        if (new HashSet<>(roles).size() != roles.size() || roles.size() > 1 &&
                roles.stream().anyMatch(r -> r.scope() != AccountRole.Scope.PROVINCE))
            throw new IllegalArgumentException("仅可组合不重复的省分角色");
        String login = value(cells, "loginName");
        String name = value(cells, "displayName");
        String email = value(cells, "email").toLowerCase(Locale.ROOT);
        if (!login.matches("1[0-9]{10}")) throw new IllegalArgumentException("登录名须为 11 位手机号");
        if (name.isEmpty() || name.length() > 100) throw new IllegalArgumentException("姓名须为 1～100 个字符");
        if (emailRequired && email.isEmpty()) throw new IllegalArgumentException("邮箱为配置必填字段");
        if (!email.isEmpty() && (email.length() > 254 || !email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")))
            throw new IllegalArgumentException("邮箱格式错误或超过 254 个字符");
        UUID province = null;
        UUID city = null;
        var scope = roles.getFirst().scope();
        if (scope == AccountRole.Scope.PROVINCE || scope == AccountRole.Scope.CITY) {
            String region = value(cells, "province");
            var matches = provinces.stream().filter(p -> p.name().equals(region)).toList();
            if (matches.isEmpty()) matches = provinces.stream()
                    .filter(p -> ProvinceCityMatcher.shortProvinceName(p.name()).equals(region)).toList();
            if (matches.size() != 1) throw new IllegalArgumentException("所属省分必填且须唯一匹配启用省分");
            UUID id = matches.getFirst().id();
            province = id;
            String location = value(cells, "city");
            if (scope == AccountRole.Scope.CITY) {
                var options = cities.stream().filter(c -> c.provinceId().equals(id)
                        && !c.legacyMunicipalityCity() && c.name().equals(location)).toList();
                if (options.size() != 1) throw new IllegalArgumentException("请选择所属省分下的有效地市");
                city = options.getFirst().id();
            } else if (!location.isEmpty()) throw new IllegalArgumentException("省分角色须清空所属地市");
        }
        return new AdminAccountCommand(login, name, email.isEmpty() ? null : email,
                roles.stream().map(AccountRole::name).sorted().toList(), province, city);
    }

    static String value(Map<String,String> cells, String key) {
        return Objects.toString(cells.get(key), "").strip();
    }

    private static AccountRole role(String token) {
        return Arrays.stream(AccountRole.values()).filter(r -> r.name().equals(token) || r.label().equals(token))
                .findFirst().orElseThrow(() -> new IllegalArgumentException("请填写有效角色名称或编码"));
    }
}
