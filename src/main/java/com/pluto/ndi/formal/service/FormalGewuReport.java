package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.FormalGewuRow;
import com.pluto.ndi.formal.mapper.FormalMapper;
import com.pluto.ndi.identity.service.ProjectDataScope.Level;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.modulith.NamedInterface;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@NamedInterface("gewu-report")
public class FormalGewuReport {
    private final FormalService formal;
    private final FormalMapper mapper;

    public FormalGewuReport(FormalService formal, FormalMapper mapper) {
        this.formal = formal;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public Result load(UUID actor, int year) {
        return load(actor, java.time.YearMonth.of(year, 12), null);
    }

    public FormalProductRules productRules() {
        return formal.productRules();
    }

    @Transactional(readOnly = true)
    public List<Integer> years(UUID actor, UUID selected) {
        return mapper.gewuYears(formal.sqlScope(formal.scope(actor, "projects:view")), selected);
    }

    @Transactional(readOnly = true)
    public Result load(UUID actor, java.time.YearMonth end, UUID selected) {
        var scope = formal.scope(actor, "projects:view");
        var projects = mapper.gewu(end, formal.sqlScope(scope), selected).stream()
                .collect(Collectors.groupingBy(FormalGewuRow::id));
        return new Result(scope.level(), projects.values().stream().map(Contract::from).toList());
    }

    @NamedInterface("gewu-report")
    public record Result(Level scope, List<Contract> contracts) {}

    @NamedInterface("gewu-report")
    public record Contract(String number, String provinceId, String provinceName, BigDecimal signed,
            BigDecimal recognized, boolean conflict, List<String> regions) {
        private static Contract from(List<FormalGewuRow> rows) {
            var p = rows.getFirst();
            var regions = rows.stream().map(FormalGewuRow::conflictProvince)
                    .filter(java.util.Objects::nonNull).distinct().sorted().toList();
            return new Contract(p.number(), p.provinceId(), p.provinceName(), p.signed(),
                    p.recognized(), p.conflict(), regions);
        }
    }
}
