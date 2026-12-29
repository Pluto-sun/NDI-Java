package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.identity.domain.IdentityErrorCode;
import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.domain.entity.UserRoleEntity;
import com.pluto.ndi.identity.repository.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class IdentityAdministrationService implements com.pluto.ndi.shared.security.AccountImportAccess {
    private final UserAccountRepository accounts;
    private final UserRoleRepository roles;
    private final UserSessionRepository sessions;
    private final PasswordEncoder passwords;
    private final OrganizationDirectory organizations;
    private final OrganizationAdministrationService organizationAdmin;
    private final AuditWriter audit;
    private final Clock clock;
    private final org.springframework.context.ApplicationEventPublisher events;
    private final com.pluto.ndi.identity.mapper.ReviewerProvinceMapper reviewers;

    public IdentityAdministrationService(
            UserAccountRepository accounts,
            UserRoleRepository roles,
            UserSessionRepository sessions,
            PasswordEncoder passwords,
            OrganizationDirectory organizations,
            OrganizationAdministrationService organizationAdmin,
            AuditWriter audit,
            Clock clock,
            com.pluto.ndi.identity.mapper.ReviewerProvinceMapper reviewers,
            org.springframework.context.ApplicationEventPublisher events) {
        this.accounts = accounts;
        this.roles = roles;
        this.sessions = sessions;
        this.passwords = passwords;
        this.organizations = organizations;
        this.organizationAdmin = organizationAdmin;
        this.audit = audit;
        this.clock = clock;
        this.reviewers = reviewers;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public Page<AdminAccountView> list(
            UUID actorId, String search, Boolean enabled, int page, int size) {
        return list(actorId, search, enabled, page, size, null, null, null);
    }

    @Transactional(readOnly = true)
    public Page<AdminAccountView> list(
            UUID actorId, String search, Boolean enabled, int page, int size, String role,
            UUID provinceId, UUID cityId) {
        requireAdministrator(actorId);
        if (page < 0 || size < 1 || size > 100 || search != null && search.length() > 100) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_INVALID);
        }
        String term = search == null ? "" : search.strip().toLowerCase(Locale.ROOT);
        String pattern = "%" + term.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        validateRegionFilter(role, provinceId, cityId);
        var result =
                accounts.search(
                        term,
                        pattern,
                        enabled,
                        role,
                        provinceId,
                        cityId,
                        PageRequest.of(page, size, Sort.by("loginName", "id")));
        var ids = result.getContent().stream().map(UserAccountEntity::id).toList();
        var mapped = reviewers.assignments(ids);
        Map<UUID, List<String>> assignments =
                ids.isEmpty()
                        ? Map.of()
                        : roles.findAssignmentsByUserIds(ids).stream()
                                .collect(
                                        Collectors.groupingBy(
                                                UserRoleAssignment::userId,
                                                Collectors.mapping(
                                                        UserRoleAssignment::roleCode,
                                                        Collectors.toList())));
        return result.map(
                user ->
                        view(
                                user,
                                assignments.getOrDefault(user.id(), List.of()),
                                mapped.getOrDefault(user.id(), List.of())));
    }

    private void validateRegionFilter(String role, UUID provinceId, UUID cityId) {
        AccountRole.Scope scope = role == null ? null : Arrays.stream(AccountRole.values())
                .filter(item -> item.name().equals(role))
                .findFirst()
                .orElseThrow(() -> new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID))
                .scope();
        if (provinceId == null && cityId == null) return;
        if (provinceId == null
                || scope == AccountRole.Scope.NATIONAL
                || scope == AccountRole.Scope.REVIEWER
                || (scope == AccountRole.Scope.PROVINCE && cityId != null)
                || organizations.findOptionalCityLocation(provinceId, cityId).isEmpty()) {
            throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        }
    }

    @Transactional(readOnly = true)
    public Configuration configuration(UUID actorId) {
        requireAdministrator(actorId);
        return new Configuration(
                Arrays.stream(AccountRole.values())
                        .map(role -> new RoleOption(role.name(), role.label(), role.scope().name()))
                        .toList(),
                organizations.findEnabledProvinces(),
                organizations.findEnabledCities());
    }

    public AdminAccountView create(UUID actorId, AdminAccountCommand command, String password) {
        lockAdministrator(actorId);
        if (!IdentityProfileService.validPassword(password))
            throw new BusinessException(IdentityErrorCode.PASSWORD_INVALID);
        var normalized = validate(command, null);
        var user =
                UserAccountEntity.create(
                        normalized.loginName(),
                        normalized.displayName(),
                        passwords.encode(password));
        user.updateAdministration(
                normalized.loginName(),
                normalized.displayName(),
                normalized.email(),
                normalized.provinceId(),
                normalized.cityId());
        checkDuplicates(user.id(), user.loginName(), user.email());
        try {
            accounts.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        }
        replaceRoles(user.id(), normalized.roleCodes());
        audit.record(
                actorId,
                "IDENTITY_ACCOUNT",
                user.id(),
                "IDENTITY_ACCOUNT_CREATED",
                snapshot(user, normalized.roleCodes()));
        return view(user, normalized.roleCodes());
    }

    public AdminAccountView update(
            UUID actorId, UUID userId, long version, AdminAccountCommand command) {
        lockAdministrator(actorId);
        var user = requireTarget(userId, version);
        var normalized = validate(command, user);
        if (actorId.equals(userId) && !normalized.roleCodes().contains("SYSTEM_ADMIN")) {
            throw new BusinessException(IdentityErrorCode.SELF_ADMIN_PROTECTED);
        }
        var originalRoles = roles.findRoleCodesByUserId(userId);
        var previous = snapshot(user, originalRoles);
        boolean wasUsableAdmin = usableAdmin(user, originalRoles);
        boolean authorizationChanged =
                !user.loginName().equals(normalized.loginName())
                        || !Objects.equals(user.provinceId(), normalized.provinceId())
                        || !Objects.equals(user.cityId(), normalized.cityId())
                        || !new HashSet<>(originalRoles)
                                .equals(new HashSet<>(normalized.roleCodes()));
        checkDuplicates(userId, normalized.loginName(), normalized.email());
        user.updateAdministration(
                normalized.loginName(),
                normalized.displayName(),
                normalized.email(),
                normalized.provinceId(),
                normalized.cityId());
        if (authorizationChanged) revoke(user);
        flushAccount();
        replaceRoles(userId, normalized.roleCodes());
        if (!normalized.roleCodes().contains("INTERFACE_REVIEWER"))
            releaseReviewer(actorId, userId);
        if (wasUsableAdmin && !usableAdmin(user, normalized.roleCodes()))
            protectLastAdministrator();
        audit.record(
                actorId,
                "IDENTITY_ACCOUNT",
                userId,
                "IDENTITY_ACCOUNT_UPDATED",
                Map.of(
                        "before",
                        previous,
                        "after",
                        snapshot(user, normalized.roleCodes()),
                        "sessionsRevoked",
                        authorizationChanged));
        return view(user, normalized.roleCodes());
    }

    public AdminAccountView setEnabled(UUID actorId, UUID userId, long version, boolean enabled) {
        lockAdministrator(actorId);
        var user = requireTarget(userId, version);
        if (actorId.equals(userId) && !enabled)
            throw new BusinessException(IdentityErrorCode.SELF_ADMIN_PROTECTED);
        var assigned = roles.findRoleCodesByUserId(userId);
        boolean wasUsableAdmin = usableAdmin(user, assigned);
        if (user.enabled() != enabled) {
            user.setEnabled(enabled);
            revoke(user);
        }
        if (!enabled) releaseReviewer(actorId, userId);
        flushAccount();
        if (wasUsableAdmin && !enabled) protectLastAdministrator();
        audit.record(
                actorId,
                "IDENTITY_ACCOUNT",
                userId,
                "IDENTITY_ACCOUNT_ENABLED_CHANGED",
                Map.of("enabled", enabled));
        return view(user, assigned);
    }

    public AdminAccountView resetPassword(
            UUID actorId, UUID userId, long version, String newPassword) {
        lockAdministrator(actorId);
        var user = requireTarget(userId, version);
        if (!IdentityProfileService.validPassword(newPassword))
            throw new BusinessException(IdentityErrorCode.PASSWORD_INVALID);
        user.changePassword(passwords.encode(newPassword));
        sessions.revokeAll(userId, Instant.now(clock));
        flushAccount();
        audit.record(actorId, "IDENTITY_ACCOUNT", userId, "IDENTITY_PASSWORD_RESET", Map.of());
        return view(user, roles.findRoleCodesByUserId(userId));
    }

    public CityOption createCity(UUID actorId, UUID provinceId, String name) {
        lockAdministrator(actorId);
        return organizationAdmin.createCity(actorId, provinceId, name);
    }

    public ProvinceOption createProvince(UUID actorId, String name) {
        lockAdministrator(actorId);
        return organizationAdmin.createProvince(actorId, name);
    }

    public List<AdminAccountView> saveReviewerMappings(
            UUID actorId, List<ReviewerMappingCommand> commands) {
        lockAdministrator(actorId);
        if (commands == null
                || commands.isEmpty()
                || commands.size() > 200
                || commands.stream().map(ReviewerMappingCommand::reviewerId).distinct().count()
                        != commands.size()) {
            throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        }
        var enabledProvinces =
                organizations.findEnabledProvinces().stream()
                        .map(ProvinceOption::id)
                        .collect(Collectors.toSet());
        var users = new LinkedHashMap<UUID, UserAccountEntity>();
        var before = new HashMap<UUID, List<UUID>>();
        var finalOwners = new HashMap<UUID, UUID>();
        reviewers.owners().stream()
                .filter(
                        owner ->
                                commands.stream()
                                        .noneMatch(
                                                command ->
                                                        command.reviewerId()
                                                                .equals(owner.reviewerId())))
                .forEach(owner -> finalOwners.put(owner.provinceId(), owner.reviewerId()));
        var affected = new HashSet<UUID>();
        for (var command :
                commands.stream()
                        .sorted(Comparator.comparing(ReviewerMappingCommand::reviewerId))
                        .toList()) {
            var user = requireTarget(command.reviewerId(), command.version());
            var assigned = roles.findRoleCodesByUserId(user.id());
            if (!user.enabled()
                    || !assigned.contains("INTERFACE_REVIEWER")
                    || assigned.contains("SYSTEM_ADMIN")
                    || command.provinceIds() == null
                    || command.provinceIds().size() > 100
                    || new HashSet<>(command.provinceIds()).size() != command.provinceIds().size()
                    || !enabledProvinces.containsAll(command.provinceIds()))
                throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
            for (var province : command.provinceIds()) {
                if (finalOwners.putIfAbsent(province, user.id()) != null)
                    throw new BusinessException(IdentityErrorCode.REVIEWER_PROVINCE_CONFLICT);
            }
            users.put(user.id(), user);
            before.put(user.id(), reviewers.provinces(user.id()));
            affected.addAll(before.get(user.id()));
            affected.addAll(command.provinceIds());
        }
        // 先释放再分配，允许同一事务内交换范围而不触发中间态唯一冲突。
        for (var command : commands) reviewers.replace(command.reviewerId(), List.of());
        for (var command : commands) {
            var user = users.get(command.reviewerId());
            reviewers.replace(user.id(), command.provinceIds());
            if (!new HashSet<>(before.get(user.id()))
                    .equals(new HashSet<>(command.provinceIds()))) {
                revoke(user);
                flushAccount();
                audit.record(
                        actorId,
                        "IDENTITY_ACCOUNT",
                        user.id(),
                        "IDENTITY_REVIEWER_PROVINCES_UPDATED",
                        Map.of("before", before.get(user.id()), "after", command.provinceIds()));
            }
        }
        events.publishEvent(new ReviewerScopeChanged(actorId, Set.copyOf(affected)));
        return users.values().stream()
                .map(user -> view(user, roles.findRoleCodesByUserId(user.id())))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<com.pluto.ndi.identity.mapper.ReviewerProvinceMapper.Owner> reviewerOwners(
            UUID actorId) {
        requireAdministrator(actorId);
        return reviewers.owners();
    }

    public List<AdminAccountView> transferReviewer(
            UUID actorId,
            UUID sourceId,
            long sourceVersion,
            UUID targetId,
            long targetVersion,
            List<UUID> provinceIds) {
        lockAdministrator(actorId);
        if (sourceId.equals(targetId)
                || provinceIds.isEmpty()
                || new HashSet<>(provinceIds).size() != provinceIds.size()
                || !reviewers.provinces(sourceId).containsAll(provinceIds))
            throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        var source = new ArrayList<>(reviewers.provinces(sourceId));
        source.removeAll(provinceIds);
        var target = new ArrayList<>(reviewers.provinces(targetId));
        target.addAll(provinceIds);
        return saveReviewerMappings(
                actorId,
                List.of(
                        new ReviewerMappingCommand(sourceId, sourceVersion, source),
                        new ReviewerMappingCommand(targetId, targetVersion, target)));
    }

    private void releaseReviewer(UUID actorId, UUID reviewerId) {
        var provinces = Set.copyOf(reviewers.provinces(reviewerId));
        reviewers.replace(reviewerId, List.of());
        events.publishEvent(new ReviewerScopeChanged(actorId, provinces));
    }

    public record ReviewerMappingCommand(UUID reviewerId, long version, List<UUID> provinceIds) {}

    @Override
    @Transactional(readOnly = true)
    public boolean canImportAccounts(UUID id) {
        return accounts.findById(id).filter(UserAccountEntity::enabled).isPresent()
                && roles.findRoleCodesByUserId(id).contains("SYSTEM_ADMIN");
    }

    void requireAdministrator(UUID id) {
        if (!canImportAccounts(id)) throw new BusinessException(IdentityErrorCode.ADMIN_REQUIRED);
    }

    void lockAdministrator(UUID id) {
        // 管理锁先于账号锁，跨实例管理操作串行；取得锁后重新检查操作者资格。
        accounts.lockAdministration();
        accounts.lockById(id)
                .filter(UserAccountEntity::enabled)
                .orElseThrow(() -> new BusinessException(IdentityErrorCode.ADMIN_REQUIRED));
        requireAdministrator(id);
    }

    private UserAccountEntity requireTarget(UUID id, long expectedVersion) {
        var user =
                accounts.lockById(id)
                        .orElseThrow(
                                () -> new BusinessException(IdentityErrorCode.ACCOUNT_NOT_FOUND));
        if (user.managementVersion() != expectedVersion)
            throw new BusinessException(IdentityErrorCode.VERSION_CONFLICT);
        return user;
    }

    private void revoke(UserAccountEntity user) {
        user.revokeCredentials();
        sessions.revokeAll(user.id(), Instant.now(clock));
    }

    private void replaceRoles(UUID id, List<String> assigned) {
        roles.deleteByUserId(id);
        roles.saveAllAndFlush(
                assigned.stream().map(code -> UserRoleEntity.assign(id, code)).toList());
    }

    private boolean usableAdmin(UserAccountEntity user, List<String> assigned) {
        return user.enabled() && user.passwordHash() != null && assigned.contains("SYSTEM_ADMIN");
    }

    private void protectLastAdministrator() {
        if (accounts.countUsableAdministrators() == 0)
            throw new BusinessException(IdentityErrorCode.LAST_ADMIN_PROTECTED);
    }

    private void checkDuplicates(UUID id, String loginName, String email) {
        if (accounts.existsByLoginNameAndIdNot(loginName, id)
                || email != null && accounts.existsByEmailAndIdNot(email, id)) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        }
    }

    private void flushAccount() {
        try {
            accounts.flush();
        } catch (DataIntegrityViolationException exception) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        }
    }

    AdminAccountCommand validateImport(AdminAccountCommand command) {
        if (command.roleCodes().contains(AccountRole.SYSTEM_ADMIN.name()))
            throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        return validate(command, null);
    }

    private AdminAccountCommand validate(AdminAccountCommand command, UserAccountEntity existing) {
        String login = command.loginName() == null ? "" : command.loginName().strip();
        String name = command.displayName() == null ? "" : command.displayName().strip();
        String email =
                command.email() == null || command.email().isBlank()
                        ? null
                        : command.email().strip().toLowerCase(Locale.ROOT);
        if ((!login.matches("1[0-9]{10}")
                        && (existing == null || !login.equals(existing.loginName())))
                || name.isBlank()
                || name.length() > 100
                || email != null
                        && (email.length() > 254
                                || !email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_INVALID);
        }
        var assigned = command.roleCodes();
        List<AccountRole> selected;
        try {
            selected = assigned.stream().map(AccountRole::valueOf).toList();
        } catch (IllegalArgumentException exception) {
            throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        }
        if (selected.isEmpty()
                || selected.size() != new HashSet<>(selected).size()
                || selected.size() > 1
                        && selected.stream()
                                .anyMatch(role -> role.scope() != AccountRole.Scope.PROVINCE)) {
            throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        }
        var provinceId = command.provinceId();
        var cityId = command.cityId();
        boolean validProvince =
                provinceId != null
                        && organizations.findEnabledProvinces().stream()
                                .anyMatch(province -> province.id().equals(provinceId));
        boolean valid =
                switch (selected.getFirst().scope()) {
                    case PROVINCE -> validProvince && cityId == null;
                    case CITY ->
                            validProvince
                                    && cityId != null
                                    && organizations
                                            .findEnabledLocation(provinceId, cityId)
                                            .filter(location -> !location.legacyMunicipalityCity()
                                                    || existing != null && cityId.equals(existing.cityId()))
                                            .isPresent();
                    case REVIEWER -> cityId == null && provinceId == null;
                    case NATIONAL -> provinceId == null && cityId == null;
                };
        if (!valid) throw new BusinessException(IdentityErrorCode.ROLE_SCOPE_INVALID);
        return new AdminAccountCommand(
                login, name, email, assigned.stream().sorted().toList(), provinceId, cityId);
    }

    private AdminAccountView view(UserAccountEntity user, List<String> assigned) {
        return view(user, assigned, reviewers.provinces(user.id()));
    }

    private AdminAccountView view(
            UserAccountEntity user, List<String> assigned, List<UUID> mappedProvinces) {
        return new AdminAccountView(
                user.id(),
                user.loginName(),
                user.displayName(),
                user.email(),
                user.provinceId(),
                user.cityId(),
                user.enabled(),
                user.passwordHash() != null,
                user.managementVersion(),
                assigned.stream().sorted().toList(),
                mappedProvinces);
    }

    private Map<String, Object> snapshot(UserAccountEntity user, List<String> assigned) {
        var detail = new LinkedHashMap<String, Object>();
        detail.put("loginName", user.loginName());
        detail.put("displayName", user.displayName());
        detail.put("email", user.email());
        detail.put("provinceId", user.provinceId());
        detail.put("cityId", user.cityId());
        detail.put("enabled", user.enabled());
        detail.put("roles", assigned.stream().sorted().toList());
        return detail;
    }

    public record RoleOption(String code, String label, String scope) {}

    public record Configuration(
            List<RoleOption> roles, List<ProvinceOption> provinces, List<CityOption> cities) {}
}
