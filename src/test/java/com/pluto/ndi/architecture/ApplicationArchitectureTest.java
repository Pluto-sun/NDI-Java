package com.pluto.ndi.architecture;

import com.pluto.ndi.NdiApplication;
import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThat;

class ApplicationArchitectureTest {

    private final ApplicationModules modules = ApplicationModules.of(NdiApplication.class);

    private static final JavaClasses PRODUCTION_CLASSES = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages("com.pluto.ndi");

    // 历史遗留豁免清单：只减不增，后续重构迁走后同步从此清单删除
    private static final Set<String> LEGACY_CONTROLLERS_OUTSIDE_CONTROLLER_PKG = Set.of(
            "com.pluto.ndi.administration.RecordDeletionController",
            "com.pluto.ndi.capabilities.DevelopmentAgentController",
            "com.pluto.ndi.capabilities.GewuDeploymentController",
            "com.pluto.ndi.capabilities.LiveAgentController",
            "com.pluto.ndi.capabilities.MonthlyTokenImportController",
            "com.pluto.ndi.capabilities.WangwuController"
    );

    private static final Set<String> LEGACY_CONTROLLERS_ACCESSING_MAPPER = Set.of(
            "com.pluto.ndi.production.controller.ProductionPlanController",
            "com.pluto.ndi.revenue.controller.RevenueController",
            "com.pluto.ndi.revenue.controller.RevenueOrganizationController",
            // 以下为本次扫描补齐的历史例外：Controller 导出/返回 Mapper 投影类型
            "com.pluto.ndi.capabilities.review.controller.AgentReviewController",
            "com.pluto.ndi.identity.controller.IdentityAdministrationController",
            "com.pluto.ndi.projects.controller.ProjectInactivityController"
    );

    // 历史遗留：Repository/Mapper 直接依赖 service 包的数据范围/DTO（新代码禁止，只减不增）
    private static final Set<String> LEGACY_DATA_ACCESS_DEPENDING_ON_SERVICES = Set.of(
            "com.pluto.ndi.backup.mapper.BackupTaskMapper",
            "com.pluto.ndi.backup.mapper.MysqlBackupMapper",
            "com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper",
            "com.pluto.ndi.capabilities.cockpit.mapper.WangwuCockpitMapper$2",
            "com.pluto.ndi.production.mapper.ProductionPlanMapper",
            "com.pluto.ndi.production.mapper.ProductionPlanMapper$1",
            "com.pluto.ndi.projects.mapper.ProjectApprovalSpecifications",
            "com.pluto.ndi.projects.mapper.ProjectApprovalSpecifications$1",
            "com.pluto.ndi.projects.mapper.ProjectInactivityMapper",
            "com.pluto.ndi.projects.mapper.ProjectInactivityMapper$1",
            "com.pluto.ndi.projects.mapper.ProjectMapper",
            "com.pluto.ndi.projects.mapper.ProjectScopeCriteria",
            "com.pluto.ndi.projects.mapper.ProjectScopeCriteria$1",
            "com.pluto.ndi.projects.mapper.ProjectScopeSql",
            "com.pluto.ndi.projects.mapper.ProjectScopeSql$1",
            "com.pluto.ndi.projects.mapper.ProjectTrendImportMapper",
            "com.pluto.ndi.projects.repository.ProjectAttributionMetricRepository",
            "com.pluto.ndi.projects.repository.ProjectDashboardActivityRepository",
            "com.pluto.ndi.projects.repository.ProjectDashboardRepository",
            "com.pluto.ndi.projects.repository.ProjectMapMetricRepository",
            "com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository",
            "com.pluto.ndi.revenue.mapper.RevenueMapper"
    );

    private static final Set<String> LEGACY_NON_REPOSITORY_IN_REPOSITORY_PKG = Set.of(
            "com.pluto.ndi.identity.repository.UserRoleAssignment",
            "com.pluto.ndi.projects.repository.ProjectActivitySourceRow",
            "com.pluto.ndi.projects.repository.ProjectCityAggregate",
            "com.pluto.ndi.projects.repository.ProjectIndustryAggregate",
            "com.pluto.ndi.projects.repository.ProjectMapMetric",
            "com.pluto.ndi.projects.repository.ProjectNameCandidate",
            "com.pluto.ndi.projects.repository.ProjectStageAggregate"
    );

    private static DescribedPredicate<JavaClass> inSet(Set<String> classNames, String description) {
        return new DescribedPredicate<>(description) {
            @Override
            public boolean test(JavaClass javaClass) {
                return classNames.contains(javaClass.getName());
            }
        };
    }

    @Test
    void verifiesApplicationModuleBoundaries() {
        modules.verify();
    }

    @Test
    void productionMigrationsMustNotCreateTriggers() throws IOException {
        Path migrations = Path.of("src/main/resources/db/migration");
        Pattern createTrigger = Pattern.compile(
                "\\bCREATE\\s+(?:DEFINER\\s*=\\s*[^;]+?\\s+)?TRIGGER\\b", Pattern.CASE_INSENSITIVE);
        try (var paths = Files.walk(migrations)) {
            var scripts = paths.filter(Files::isRegularFile)
                    .filter(path -> path.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".sql"))
                    .toList();
            assertThat(scripts).as("SQL migrations under %s", migrations).isNotEmpty();
            for (Path script : scripts) {
                assertThat(createTrigger.matcher(Files.readString(script)).find())
                        .as("CREATE TRIGGER is forbidden in %s", script).isFalse();
            }
        }
    }

    @Test
    void controllersMustResideInControllerPackage() {
        classes()
                .that().areAnnotatedWith(RestController.class)
                .or().areAnnotatedWith(Controller.class)
                .and(DescribedPredicate.not(inSet(
                        LEGACY_CONTROLLERS_OUTSIDE_CONTROLLER_PKG, "legacy controllers outside controller package")))
                .should().resideInAPackage("..controller..")
                .because("新增 Controller 必须放在各业务模块的 controller 包下，禁止在模块根目录平铺")
                .check(PRODUCTION_CLASSES);
    }

    @Test
    void controllerPackageMustOnlyContainControllers() {
        classes()
                .that().resideInAPackage("..controller..")
                .and().areTopLevelClasses()
                .and().haveSimpleNameNotEndingWith("Request") // 仅豁免 projects.controller 历史 *Request
                .should().haveSimpleNameEndingWith("Controller")
                .because("controller 包内只允许存放 *Controller，请求/响应 DTO 请放入 dto 包")
                .check(PRODUCTION_CLASSES);
    }

    @Test
    void newRequestDtosMustNotBePlacedInControllerPackage() {
        classes()
                .that().resideInAPackage("..controller..")
                .and().areTopLevelClasses()
                .and().haveSimpleNameEndingWith("Request")
                .should().resideInAPackage("com.pluto.ndi.projects.controller")
                .because("禁止在 controller 包中新增 *Request 文件，请统一放入对应模块的 dto 包")
                .check(PRODUCTION_CLASSES);
    }

    @Test
    void controllersMustNotDependOnRepositoriesOrMappers() {
        noClasses()
                .that().resideInAPackage("..controller..")
                .and(DescribedPredicate.not(inSet(
                        LEGACY_CONTROLLERS_ACCESSING_MAPPER, "legacy controllers accessing mapper directly")))
                .should().dependOnClassesThat().resideInAnyPackage("..repository..", "..mapper..")
                .because("Controller 必须经由 Service 调用数据层，禁止直连 Repository 或 Mapper")
                .check(PRODUCTION_CLASSES);
    }

    @Test
    void dataAccessLayerMustNotDependOnControllersOrServices() {
        noClasses()
                .that().resideInAnyPackage("..repository..", "..mapper..")
                .and(DescribedPredicate.not(inSet(
                        LEGACY_DATA_ACCESS_DEPENDING_ON_SERVICES, "legacy data access depending on services")))
                .should().dependOnClassesThat().resideInAnyPackage("..controller..", "..service..")
                .because("Repository/Mapper 禁止反向依赖 Controller 或 Service")
                .check(PRODUCTION_CLASSES);
    }

    @Test
    void repositoryPackageMustOnlyContainRepositories() {
        classes()
                .that().resideInAPackage("..repository..")
                .and().areTopLevelClasses()
                .and(DescribedPredicate.not(inSet(
                        LEGACY_NON_REPOSITORY_IN_REPOSITORY_PKG, "legacy projections in repository package")))
                .should().haveSimpleNameEndingWith("Repository")
                .because("repository 包仅存放 *Repository 接口，查询投影/聚合结果请放入 dto 包")
                .check(PRODUCTION_CLASSES);
    }
}
