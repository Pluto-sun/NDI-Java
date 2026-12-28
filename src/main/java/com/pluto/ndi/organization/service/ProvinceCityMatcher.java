package com.pluto.ndi.organization.service;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 省内地市三级智能归一化匹配工具（纯内存、无数据库依赖），供计收与正式项目等模块复用。
 *
 * <p>匹配顺序（逐级命中即止；任一级出现多地市歧义或 0 命中时按规则返回空）：
 * <ol>
 *   <li>一级精确匹配：与省内启用地市全称或标准简称完全一致；</li>
 *   <li>二级前后缀剥离匹配：剥离常见组织前后缀及本省省名/省简称后，与地市全称或标准简称精确匹配；</li>
 *   <li>三级省内包含匹配：在目标省内启用地市简称集合中做子串包含匹配，仅唯一命中 1 个地市时返回。</li>
 * </ol>
 */
public final class ProvinceCityMatcher {

    public record CityCandidate(UUID id, String cityName) {}

    private static final String[] CITY_ADMIN_SUFFIXES = {
        "特别行政区", "维吾尔自治区", "壮族自治区", "回族自治区",
        "土家族苗族自治县", "苗族土家族自治县",
        "自治区", "自治州", "自治市", "自治县", "自治旗",
        "地区", "林区", "新区", "省", "市", "盟", "区", "县", "旗"
    };

    private static final String[] PROVINCE_ADMIN_SUFFIXES = {
        "特别行政区", "维吾尔自治区", "壮族自治区", "回族自治区", "自治区", "省", "市"
    };

    private static final String[] ORG_PREFIXES = {
        "中国联合网络通信有限公司", "中国联通", "联通"
    };

    private static final String[] ORG_SUFFIXES = {
        "市级分公司", "地市分公司", "市分公司", "地市公司", "省分公司",
        "分公司", "市公司", "公司", "中国联通", "联通", "本部", "办事处", "营业部"
    };

    private static final Set<String> NON_CITY_EXACT = Set.of(
            "具体组织", "本部", "省本部", "省公司", "省分公司");

    private static final Pattern MISSING_MARKER = Pattern.compile("^([-–—－]+|[Nn]/[Aa])$");
    private static final Pattern WHITESPACE = Pattern.compile("[\\s\\u3000]+");

    private ProvinceCityMatcher() {}

    /** 在指定省份的启用地市列表中执行三级智能归一化，返回唯一命中的地市 ID。 */
    public static Optional<UUID> match(String provinceName, List<CityCandidate> cities, String rawInput) {
        if (rawInput == null || cities == null || cities.isEmpty()) {
            return Optional.empty();
        }
        String input = rawInput.replace('\u3000', ' ').strip();
        if (input.isEmpty() || MISSING_MARKER.matcher(input).matches() || isNonCityMarker(input)) {
            return Optional.empty();
        }

        List<PreparedCity> catalog = cities.stream()
                .filter(c -> c != null && c.id() != null && c.cityName() != null && !c.cityName().isBlank())
                .map(c -> new PreparedCity(c.id(), c.cityName().strip(), shortCityName(c.cityName().strip())))
                .toList();
        if (catalog.isEmpty()) {
            return Optional.empty();
        }

        // 一级：全称精确 -> 简称精确
        MatchResult tier1Full = matchFull(catalog, input);
        if (tier1Full.decided()) return tier1Full.cityId();
        MatchResult tier1Short = matchShort(catalog, input, shortCityName(input));
        if (tier1Short.decided()) return tier1Short.cityId();

        // 二级：先仅剥离组织前后缀，再剥离本省名/省简称 + 组织前后缀
        String compact = WHITESPACE.matcher(input).replaceAll("");
        String fullProv = provinceName == null ? "" : provinceName.strip();
        String shortProv = shortProvinceName(fullProv);
        String orgOnly = stripOrgSuffixes(stripOrgPrefixes(compact));
        if (!orgOnly.isEmpty()) {
            MatchResult tier2OrgFull = matchFull(catalog, orgOnly);
            if (tier2OrgFull.decided()) return tier2OrgFull.cityId();
            if (!orgOnly.equals(fullProv) && !orgOnly.equals(shortProv)) {
                MatchResult tier2OrgShort = matchShort(catalog, orgOnly, shortCityName(orgOnly));
                if (tier2OrgShort.decided()) return tier2OrgShort.cityId();
            }
        }

        String provStripped = stripProvinceAndOrg(compact, provinceName);
        if (!provStripped.isEmpty()) {
            MatchResult tier2ProvFull = matchFull(catalog, provStripped);
            if (tier2ProvFull.decided()) return tier2ProvFull.cityId();
            MatchResult tier2ProvShort = matchShort(catalog, provStripped, shortCityName(provStripped));
            if (tier2ProvShort.decided()) return tier2ProvShort.cityId();

            // 三级：省内启用地市简称子串包含（仅唯一命中 1 个地市时绑定）
            MatchResult tier3 = matchSubstring(catalog, provStripped);
            if (tier3.decided()) return tier3.cityId();
        }
        return Optional.empty();
    }

    public static String shortCityName(String name) {
        return stripSuffixKeepMinTwo(name, CITY_ADMIN_SUFFIXES);
    }

    public static String shortProvinceName(String name) {
        return stripSuffixKeepMinTwo(name, PROVINCE_ADMIN_SUFFIXES);
    }

    private static boolean isNonCityMarker(String input) {
        return NON_CITY_EXACT.contains(input)
                || input.endsWith("省本部")
                || input.endsWith("省公司")
                || input.endsWith("省分公司");
    }

    private static String stripSuffixKeepMinTwo(String raw, String[] suffixes) {
        if (raw == null) return "";
        String value = raw.strip();
        for (String suffix : suffixes) {
            if (value.endsWith(suffix) && value.length() - suffix.length() >= 2) {
                return value.substring(0, value.length() - suffix.length());
            }
        }
        return value;
    }

    private static String stripOrgPrefixes(String value) {
        String current = value;
        boolean changed;
        do {
            changed = false;
            for (String prefix : ORG_PREFIXES) {
                if (current.startsWith(prefix)) {
                    current = current.substring(prefix.length());
                    changed = true;
                    break;
                }
            }
        } while (changed);
        return current;
    }

    private static String stripOrgSuffixes(String value) {
        String current = value;
        boolean changed;
        do {
            changed = false;
            for (String suffix : ORG_SUFFIXES) {
                if (current.endsWith(suffix)) {
                    current = current.substring(0, current.length() - suffix.length());
                    changed = true;
                    break;
                }
            }
        } while (changed);
        return current;
    }

    private static String stripProvinceAndOrg(String compact, String provinceName) {
        String current = stripOrgPrefixes(compact);
        if (provinceName != null && !provinceName.isBlank()) {
            String fullProv = provinceName.strip();
            String shortProv = shortProvinceName(fullProv);
            if (current.startsWith(fullProv)) {
                current = current.substring(fullProv.length());
            } else if (shortProv.length() >= 2
                    && current.startsWith(shortProv)
                    && !(current.length() > shortProv.length() && current.charAt(shortProv.length()) == '市')) {
                current = current.substring(shortProv.length());
            }
        }
        return stripOrgSuffixes(stripOrgPrefixes(current));
    }

    private static MatchResult matchFull(List<PreparedCity> catalog, String candidate) {
        UUID found = null;
        int count = 0;
        for (PreparedCity city : catalog) {
            if (city.fullName().equals(candidate)) {
                found = city.id();
                count++;
            }
        }
        return MatchResult.of(count, found);
    }

    private static MatchResult matchShort(List<PreparedCity> catalog, String candidate, String candidateShort) {
        UUID found = null;
        int count = 0;
        for (PreparedCity city : catalog) {
            if (city.shortName().equals(candidate) || city.shortName().equals(candidateShort)) {
                found = city.id();
                count++;
            }
        }
        return MatchResult.of(count, found);
    }

    private static MatchResult matchSubstring(List<PreparedCity> catalog, String target) {
        UUID found = null;
        int count = 0;
        for (PreparedCity city : catalog) {
            if (city.shortName().length() >= 2 && target.contains(city.shortName())) {
                found = city.id();
                count++;
            }
        }
        return MatchResult.of(count, found);
    }

    private record PreparedCity(UUID id, String fullName, String shortName) {}

    private record MatchResult(boolean decided, Optional<UUID> cityId) {
        static MatchResult of(int count, UUID id) {
            if (count == 0) return new MatchResult(false, Optional.empty());
            if (count == 1) return new MatchResult(true, Optional.of(id));
            return new MatchResult(true, Optional.empty());
        }
    }
}
