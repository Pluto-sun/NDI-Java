package com.pluto.ndi.capabilities.review.service;

import static com.pluto.ndi.capabilities.util.CapabilityErrors.*;

import com.pluto.ndi.capabilities.review.mapper.AgentReviewMapper.Entry;
import com.pluto.ndi.identity.service.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class AgentReviewAccess {
  private final IdentityDirectory identities;
  private final JdbcTemplate jdbc;
  private static final Set<String> PROVINCE =
      Set.of("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER", "PROVINCE_INTELLIGENT_LEADER");

  public AgentReviewAccess(IdentityDirectory identities, JdbcTemplate jdbc) {
    this.identities = identities;
    this.jdbc = jdbc;
  }

  public List<String> roles(UUID actor) {
    identities.findProjectActor(actor).filter(ProjectActor::enabled).orElseThrow(() -> forbidden());
    return identities.findProjectUser(actor).orElseThrow(() -> forbidden()).roleCodes();
  }

  public boolean role(UUID actor, String role) {
    return roles(actor).contains(role);
  }

  public boolean hasAccess(UUID actor) {
    return has(actor, "view");
  }

  public boolean has(UUID actor, String action) {
    return identities.hasPermission(actor, key(action));
  }

  public void require(UUID actor) {
    require(actor, "view");
  }

  public void require(UUID actor, String action) {
    if (!has(actor, action)) throw RolePermissionService.forbidden();
  }

  private String key(String action) {
    return "capability.agent_reviews:" + action;
  }

  public boolean coversProvince(UUID actor, UUID province, String action) {
    return identities.findPermissionScope(actor, key(action))
        .filter(scope -> scope.level() == ProjectDataScope.Level.NATIONAL
            || province != null && (scope.provinceIds().contains(province)
                || province.equals(scope.additionalCityProvince())
                || scope.level() == ProjectDataScope.Level.CITY
                    && identities.findProjectUser(actor).map(ProjectUser::provinceId).filter(province::equals).isPresent()))
        .isPresent();
  }

  public boolean coversRecord(UUID actor, Entry entry, String action) {
    if (entry.provinceId() == null)
      return has(actor, action) && (actor.equals(entry.createdBy()) || coversProvince(actor, null, action));
    return coversProvince(actor, entry.provinceId(), action);
  }

  public boolean responsible(UUID actor, UUID province) {
    return province != null
        && jdbc.queryForObject(
                "SELECT COUNT(*) FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)"
                    + " AND province_id=UUID_TO_BIN(?)",
                Long.class,
                actor.toString(),
                province.toString())
            > 0;
  }

  public void application(UUID actor, UUID province) {
    requireApplication(actor, province, "create");
  }

  public void requireApplication(UUID actor, UUID province, String action) {
    require(actor, action);
    if (province != null && !coversProvince(actor, province, action))
      throw RolePermissionService.forbidden();
  }

  public void importAccess(UUID actor) {
    require(actor, "import");
  }

  public void read(UUID actor, Entry entry) {
    require(actor);
    var roles = identities.grantingRoleCodes(actor, key("view"));
    if (national(roles)) return;
    if (roles.contains("INTERFACE_REVIEWER")
        && (responsible(actor, entry.provinceId())
            || entry.provinceId() == null && entry.createdBy().equals(actor))) return;
    var a = identities.findProjectActor(actor).orElseThrow();
    if (entry.status().equals("REVIEWED") && Objects.equals(a.provinceId(), entry.provinceId())
        && roles.stream().anyMatch(AgentReviewAccess::local)) return;
    throw RolePermissionService.forbidden();
  }

  /** SQL 在分页和聚合前统一限定读取范围，角色授权按并集计算。 */
  public String predicate(UUID actor, List<Object> args) {
    return predicate(actor, args, "view");
  }

  public String predicate(UUID actor, List<Object> args, String action) {
    require(actor, action);
    var roles = identities.grantingRoleCodes(actor, key(action));
    if (national(roles)) return "deleted_at IS NULL";
    var parts = new ArrayList<String>();
    if (roles.contains("INTERFACE_REVIEWER")) {
      parts.add(
          "(province_id IN (SELECT province_id FROM identity_reviewer_province WHERE"
              + " reviewer_id=UUID_TO_BIN(?)) OR (province_id IS NULL AND"
              + " created_by=UUID_TO_BIN(?)))");
      args.add(actor.toString());
      args.add(actor.toString());
    }
    if (roles.stream().anyMatch(AgentReviewAccess::local)) {
      parts.add("(status='REVIEWED' AND province_id=UUID_TO_BIN(?))");
      args.add(Objects.toString(identities.findProjectActor(actor).orElseThrow().provinceId(), null));
    }
    return "deleted_at IS NULL AND (" + (parts.isEmpty() ? "FALSE" : String.join(" OR ", parts)) + ")";
  }

  private static boolean local(String role) {
    return PROVINCE.contains(role) || role.equals("CITY_REPORTER");
  }

  private static boolean national(List<String> roles) {
    return roles.stream().anyMatch(Set.of("SYSTEM_ADMIN", "GROUP_REVIEWER", "DS_TECH", "DS_INTELLIGENCE", "GD_DPASS")::contains);
  }

  public List<ProjectUser> reviewers() {
    return identities.findEnabledProjectUsers().stream()
        .filter(u -> u.roleCodes().contains("DS_INTELLIGENCE"))
        .toList();
  }
}
