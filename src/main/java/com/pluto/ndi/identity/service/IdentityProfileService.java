package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.identity.domain.AccountRole.Scope;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import com.pluto.ndi.identity.domain.IdentityErrorCode;
import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.repository.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class IdentityProfileService {
    private final UserAccountRepository accounts;
    private final UserRoleRepository roles;
    private final UserSessionRepository sessions;
    private final PasswordEncoder passwords;
    private final AuditWriter audit;
    private final Clock clock;
    private final com.pluto.ndi.identity.mapper.ReviewerProvinceMapper reviewers;
    private final OrganizationDirectory directory;

    public IdentityProfileService(UserAccountRepository accounts, UserRoleRepository roles,
            UserSessionRepository sessions, PasswordEncoder passwords, AuditWriter audit, Clock clock,
            com.pluto.ndi.identity.mapper.ReviewerProvinceMapper reviewers, OrganizationDirectory directory) {
        this.accounts = accounts; this.roles = roles; this.sessions = sessions;
        this.passwords = passwords; this.audit = audit; this.clock = clock;
        this.reviewers = reviewers;
        this.directory = directory;
    }

    @Transactional(readOnly = true)
    public IdentityUserView current(UUID id) {
        return view(accounts.findById(id).filter(UserAccountEntity::enabled)
                .orElseThrow(() -> new BusinessException(IdentityErrorCode.SESSION_INVALID)));
    }

    /** 历史记录保留停用账号的提交人信息，不改变会话的启用校验。 */
    @Transactional(readOnly = true)
    public Optional<IdentityUserView> historicalProfile(UUID id) {
        return accounts.findById(id).map(this::view);
    }

    public IdentityUserView update(UUID id, String displayName, String email) {
        var user = requireLocked(id);
        String name = displayName == null ? "" : displayName.strip();
        String normalizedEmail = email == null || email.isBlank() ? null : email.strip().toLowerCase(Locale.ROOT);
        if (name.isBlank() || name.length() > 100 || normalizedEmail != null
                && (normalizedEmail.length() > 254 || !normalizedEmail.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))) {
            throw new BusinessException(IdentityErrorCode.PROFILE_INVALID);
        }
        if (normalizedEmail != null && accounts.existsByEmailAndIdNot(normalizedEmail, id)) {
            throw new BusinessException(IdentityErrorCode.EMAIL_CONFLICT);
        }
        user.updateProfile(name, normalizedEmail);
        try { accounts.flush(); }
        catch (DataIntegrityViolationException exception) { throw new BusinessException(IdentityErrorCode.EMAIL_CONFLICT); }
        audit.record(id, "IDENTITY_ACCOUNT", id, "IDENTITY_PROFILE_UPDATED", Map.of());
        return view(user);
    }

    public void changeLoginName(UUID id, String currentPassword, String newLoginName) {
        var user = requireLocked(id);
        if (currentPassword == null || user.passwordHash() == null
                || !passwords.matches(currentPassword, user.passwordHash())) {
            throw new BusinessException(IdentityErrorCode.CURRENT_PASSWORD_INVALID);
        }
        String name = Objects.toString(newLoginName, "").strip();
        if (!name.matches("1[0-9]{10}") || name.equals(user.loginName())) {
            throw new BusinessException(IdentityErrorCode.LOGIN_NAME_INVALID);
        }
        if (accounts.existsByLoginNameAndIdNot(name, id)) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        }
        var before = user.loginName();
        user.changeLoginName(name);
        try { accounts.flush(); }
        catch (DataIntegrityViolationException exception) {
            throw new BusinessException(IdentityErrorCode.ACCOUNT_CONFLICT);
        }
        sessions.revokeAll(id, Instant.now(clock));
        audit.record(id, "IDENTITY_ACCOUNT", id, "IDENTITY_LOGIN_NAME_CHANGED",
                Map.of("before", before, "after", name));
    }

    public void changePassword(UUID id, String currentPassword, String newPassword) {
        var user = requireLocked(id);
        if (currentPassword == null || user.passwordHash() == null || !passwords.matches(currentPassword, user.passwordHash())) {
            throw new BusinessException(IdentityErrorCode.CURRENT_PASSWORD_INVALID);
        }
        if (!validPassword(newPassword) || passwords.matches(newPassword, user.passwordHash())) {
            throw new BusinessException(IdentityErrorCode.PASSWORD_INVALID);
        }
        user.changePassword(passwords.encode(newPassword));
        sessions.revokeAll(id, Instant.now(clock));
        audit.record(id, "IDENTITY_ACCOUNT", id, "IDENTITY_PASSWORD_CHANGED", Map.of());
    }

    static boolean validPassword(String password) {
        return password != null && !password.isBlank() && password.length() >= 6 && password.length() <= 128;
    }
    private UserAccountEntity requireLocked(UUID id) {
        return accounts.lockById(id).filter(UserAccountEntity::enabled)
                .orElseThrow(() -> new BusinessException(IdentityErrorCode.SESSION_INVALID));
    }
    private IdentityUserView view(UserAccountEntity user) {
        var codes = roles.findRoleCodesByUserId(user.id());
        var assigned = reviewers.provinces(user.id());
        var labels = new ArrayList<String>();
        var scopes = new LinkedHashSet<Scope>();
        for (String code : codes) {
            try {
                var role = AccountRole.valueOf(code);
                labels.add(role.label());
                scopes.add(role.scope());
            } catch (IllegalArgumentException unknownRole) {
                labels.add(code);
            }
        }
        return new IdentityUserView(user.id(), user.loginName(), user.displayName(), user.email(),
                user.provinceId(), user.cityId(), codes, assigned, labels, scopeLabel(user, scopes, assigned));
    }

    private String scopeLabel(UserAccountEntity user, Set<Scope> scopes, List<UUID> assigned) {
        if (scopes.contains(Scope.NATIONAL)) return "全国";
        if (scopes.isEmpty()) return "未配置组织范围";

        var ids = new LinkedHashSet<UUID>();
        if (scopes.contains(Scope.REVIEWER)) ids.addAll(assigned);
        if (user.provinceId() != null && (scopes.contains(Scope.PROVINCE) || scopes.contains(Scope.CITY))) {
            ids.add(user.provinceId());
        }
        var provinces = directory.findProvinceNames(ids);
        String province = user.provinceId() == null ? null : provinces.get(user.provinceId());
        var labels = new LinkedHashSet<String>();
        for (Scope scope : scopes) {
            labels.add(switch (scope) {
                case NATIONAL -> "全国";
                case PROVINCE -> missing(province) ? "本省范围" : province;
                case CITY -> cityLabel(user.cityId(), province);
                case REVIEWER -> reviewerLabel(assigned, provinces);
            });
        }
        return String.join("；", labels);
    }

    private String cityLabel(UUID id, String province) {
        String city = id == null ? null : directory.findCityNames(List.of(id)).get(id);
        if (missing(city)) return "本地市范围";
        return missing(province) ? city : province + " / " + city;
    }

    private String reviewerLabel(List<UUID> assigned, Map<UUID, String> provinces) {
        if (assigned.isEmpty()) return "未配置负责范围";
        var names = assigned.stream().map(provinces::get).toList();
        if (names.stream().anyMatch(IdentityProfileService::missing)) {
            return "所负责省分（共 " + assigned.size() + " 省）";
        }
        return "负责省分：" + String.join("、", names);
    }

    private static boolean missing(String name) {
        return name == null || name.isBlank();
    }
}
