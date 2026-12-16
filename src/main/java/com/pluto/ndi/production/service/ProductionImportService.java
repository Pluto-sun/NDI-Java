package com.pluto.ndi.production.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.organization.service.OrganizationLocation;
import com.pluto.ndi.production.domain.*;
import com.pluto.ndi.production.mapper.ProductionImportMapper;
import com.pluto.ndi.production.util.ProductionRules;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.*;

/** 排产保留业务转换，向导和任务持久化复用公共引擎。 */
@Service
@Transactional
public class ProductionImportService extends TabularImportEngine<ProductionPlan.Command> {
    private final ProductionAccessService access;
    private final ProductionPlanService plans;
    private final OrganizationDirectory organizations;

    public ProductionImportService(
            ProductionAccessService access,
            ProductionPlanService plans,
            ProductionImportMapper tasks,
            ImportWorkbookDirectory files,
            OrganizationDirectory organizations,
            ObjectMapper json,
            Clock clock,
            AuditWriter audit) {
        super(tasks, files, json, clock, audit, "production");
        this.access = access;
        this.plans = plans;
        this.organizations = organizations;
    }

    protected void authorize(UUID actor) {
        requireImport(actor);
    }

    public void requireImport(UUID actor) {
        access.importScope(actor);
    }

    protected List<String> fields() {
        return ProductionImport.fields();
    }

    protected List<Rule> rules() {
        return ProductionImport.rules();
    }

    protected List<String> missing(Map<String, String> mapping) {
        var missing = new ArrayList<>(ImportWorkflow.missing(mapping, ProductionImport.REQUIRED));
        if (ProductionImport.AMOUNTS.stream()
                .noneMatch(f -> !mapping.getOrDefault(f, "").isBlank())) missing.add("至少一项排产金额");
        return missing;
    }

    @Override
    public Task current(UUID actor) {
        return currentFields(super.current(actor));
    }

    @Override
    public Task save(UUID actor, UUID id, long version, int step, Configuration config, List<Integer> selected) {
        return currentFields(super.save(actor, id, version, step, withoutLegacyCategory(config), selected));
    }

    private Task currentFields(Task task) {
        if (task == null || task.inspection().fields().equals(fields())) return task;
        var inspection = new ExcelWorkbook.Inspection(
                task.inspection().fileName(), fields(), task.inspection().sheets());
        return new Task(task.id(), task.version(), task.step(), task.fileName(), inspection,
                withoutLegacyCategory(task.configuration()), task.selectedRows(), task.batch(), task.updatedAt(), rules());
    }

    private Configuration withoutLegacyCategory(Configuration config) {
        if (config == null || config.fieldMapping() == null || !config.fieldMapping().containsKey("三化类别"))
            return config;
        var mapping = new LinkedHashMap<>(config.fieldMapping());
        mapping.remove("三化类别");
        return new Configuration(config.sheetName(), config.headerRowNo(), mapping);
    }

    @Override
    protected List<ExcelWorkbook.Line> read(byte[] bytes, Configuration config)
            throws java.io.IOException {
        return ExcelWorkbook.read(bytes, config.sheetName(), config.headerRowNo(),
                config.fieldMapping(), fields(), Set.of(), sourceHeaders(), Set.copyOf(ProductionImport.AMOUNTS));
    }

    @Override
    protected boolean canReviseField(Configuration config, String field) {
        return super.canReviseField(config, field)
                && (!ProductionImport.AMOUNTS.contains(field)
                        || !config.fieldMapping().getOrDefault(field, "").isBlank());
    }

    @Override
    protected List<String> independentErrors(UUID actor, Map<String,String> cells) {
        var messages = new ArrayList<>(super.independentErrors(actor,cells));
        var errors = new ValidationErrors();
        for(int i=0;i<7;i++) { final int index=i; var field=ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(i));
            var value=errors.get(field,()->amount(cells,index));
            if(value!=null && (value.signum()<0 || value.stripTrailingZeros().scale()>4 || value.compareTo(new BigDecimal("10000000000000000"))>=0)) errors.add(field,"须为非负数，最多四位小数，整数部分最多十六位");
        }
        if(!cells.getOrDefault("排产月份", "").isBlank()) errors.get("排产月份", () -> java.time.YearMonth.parse(planMonth(cells.get("排产月份"))));
        for (var entry : Map.of("项目名称",300,"客户名称",300,"接口人",100,"项目状态",200,"备注",2000,"产品简介",2000).entrySet())
            if (Objects.toString(cells.get(entry.getKey()), "").strip().length()>entry.getValue()) errors.add(entry.getKey(),"最多"+entry.getValue()+"字");
        messages.addAll(errors.messages()); return messages;
    }

    protected ProductionPlan.Command validate(UUID actor, Map<String, String> cells) {
        return plans.validate(actor, command(cells));
    }

    @Override
    protected java.util.function.Function<Map<String, String>, ProductionPlan.Command> batchValidator(UUID actor) {
        var scope = access.importScope(actor);
        var locations = new HashMap<List<String>, Optional<OrganizationLocation>>();
        return cells -> {
            var key = Arrays.asList(cells.get("省分"), cells.get("地市"));
            var location = locations.computeIfAbsent(key,
                    names -> organizations.findOptionalCityLocationByNames(names.getFirst(), names.getLast()))
                    .orElseThrow(() -> invalid("省分或地市未在系统启用，或地市与省分不匹配"));
            var command = ProductionRules.validate(command(cells, location));
            if (!scope.writable() || !scope.contains(command.provinceId(), command.cityId()))
                throw new BusinessException(ProductionError.forbidden());
            return command;
        };
    }

    @Override
    protected Set<ProductionPlan.Command> existingDuplicates(List<ProductionPlan.Command> commands) {
        return plans.existingDuplicates(commands);
    }

    @Override
    protected UUID createValidated(UUID actor, Map<String, String> cells, ProductionPlan.Command command) {
        return plans.createImported(actor, command);
    }

    protected ProductionPlan.Command duplicateCandidate(UUID actor, Map<String,String> cells) {
        try {
            var key = new LinkedHashMap<>(cells);
            ProductionImport.AMOUNTS.forEach(f -> key.put(f, ""));
            var candidate = command(key);
            if (candidate.projectName() == null || candidate.projectName().isBlank() || candidate.planMonth() == null) return null;
            java.time.YearMonth.parse(candidate.planMonth());
            return candidate;
        } catch (BusinessException | IllegalArgumentException ignored) { return null; }
    }

    protected Object duplicateKey(ProductionPlan.Command c) {
        return Arrays.asList(
                c.planMonth(),
                c.provinceId(),
                c.cityId(),
                ProductionRules.normalize(c.projectName()),
                ProductionRules.normalize(c.customerName()));
    }

    protected boolean duplicate(ProductionPlan.Command c) {
        return plans.duplicate(c);
    }

    protected UUID create(UUID actor, Map<String, String> cells) {
        return plans.create(actor, command(cells)).id();
    }

    protected BusinessException invalid(String text) {
        return new BusinessException(ProductionError.invalid(text));
    }

    protected BusinessException conflict() {
        return new BusinessException(ProductionError.conflict());
    }

    private ProductionPlan.Command command(Map<String, String> c) {
        var location =
                organizations
                        .findOptionalCityLocationByNames(c.get("省分"), c.get("地市"))
                        .orElseThrow(() -> invalid("省分或地市未在系统启用，或地市与省分不匹配"));
        return command(c, location);
    }

    private ProductionPlan.Command command(Map<String, String> c, OrganizationLocation location) {
        var errors = new ValidationErrors();
        var amounts = new ArrayList<BigDecimal>();
        for (int i=0;i<7;i++) { final int index=i; amounts.add(errors.get(ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(i)), () -> amount(c,index))); }
        errors.throwIfAny(this::invalid);
        String month = planMonth(c.get("排产月份"));
        return new ProductionPlan.Command(
                c.get("接口人"),
                month,
                location.provinceId(),
                location.cityId(),
                c.get("项目名称"),
                c.get("客户名称"),
                null,
                amounts.get(0),
                amounts.get(1),
                amounts.get(2),
                amounts.get(3),
                amounts.get(4),
                amounts.get(5),
                amounts.get(6),
                c.get("项目状态"),
                c.get("备注"),
                c.get("产品简介"));
    }

    private String planMonth(String value) {
        String month =
                Objects.toString(value, "")
                        .strip()
                        .replace("年", "-")
                        .replace("月", "")
                        .replace("/", "-");
        if (month.matches("[0-9]{4}-[0-9]"))
            month = month.substring(0, 5) + "0" + month.substring(5);
        if (month.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) month = month.substring(0, 7);
        return month;
    }

    private BigDecimal amount(Map<String, String> c, int index) {
        var value = c.getOrDefault(ProductionImport.AMOUNTS.get(index), "").strip();
        if (value.isEmpty()) return null;
        try {
            if (value.contains(",") && !value.matches("-?[0-9]{1,3}(,[0-9]{3})+(\\.[0-9]+)?"))
                throw new NumberFormatException();
            return new BigDecimal(value.replace(",", ""));
        } catch (NumberFormatException e) {
            throw invalid(ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(index)) + "须为数字");
        }
    }
}
