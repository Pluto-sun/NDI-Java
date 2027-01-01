package com.pluto.ndi.capabilities.review.service;

import static com.pluto.ndi.identity.dto.ApprovalOperationType.AGENT_REVIEW;
import static com.pluto.ndi.capabilities.util.CapabilityErrors.*;

import com.pluto.ndi.capabilities.review.mapper.AgentReviewMapper.Entry;
import com.pluto.ndi.identity.service.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class AgentReviewAccess {
  private final IdentityDirectory identities;
  private final ApprovalPolicyService policies;
  private final JdbcTemplate jdbc;
  private static final Set<String> PROVINCE =
      Set.of("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER", "PROVINCE_INTELLIGENT_LEADER");

  public AgentReviewAccess(IdentityDirectory identities, JdbcTemplate jdbc, ApprovalPolicyService policies) {
    this.policies = policies;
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
    return coversScope(actor, province, key(action));
  }

  boolean approvalScope(UUID actor, UUID province) {
    return coversScope(actor, province, "approvals:view");
  }

  private boolean coversScope(UUID actor, UUID province, String permission) {
    return identities.findPermissionScope(actor, permission)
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
    if (canApprove(actor, entry)) return;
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

  public boolean canInitiate(UUID actor, Entry entry) {
    return (entry.status().equals("DRAFT") || entry.status().equals("RETURNED"))
        && coversRecord(actor, entry, "edit");
  }

  public boolean canApprove(UUID actor, Entry entry) {
    return "PENDING_REVIEW".equals(entry.status()) && messagePermission(actor, "approvals")
        && eligible(actor, entry.policyJson(), entry.provinceId(), entry.submittedBy());
  }

  private boolean eligible(UUID actor, String json, UUID province, UUID submitter) {
    return submitter != null && !actor.equals(submitter)
        && policies.canApprove(actor, AGENT_REVIEW, policies.fromJson(json), province, null, submitter);
  }

  public List<UUID> workflowPending(UUID actor) {
    var args = new ArrayList<Object>();
    return pendingIds(actor, " WHERE " + pendingPredicate(actor, args), args).stream()
        .map(UUID::fromString).toList();
  }

  String pendingPredicate(UUID actor, List<Object> args) {
    if (!messagePermission(actor, "approvals")) throw RolePermissionService.forbidden();
    args.add(actor.toString());
    return "deleted_at IS NULL AND status='PENDING_REVIEW' AND submitted_by<>UUID_TO_BIN(?)";
  }

  List<String> pendingIds(UUID actor, String where, List<Object> args) {
    var reviewer = policies.reviewer(actor, AGENT_REVIEW);
    return jdbc.query("""
        SELECT BIN_TO_UUID(id),approver_policy_json,BIN_TO_UUID(province_id),BIN_TO_UUID(submitted_by)
        FROM capability_agent_review
        """ + where + " ORDER BY updated_at DESC,id", (rs, n) ->
            reviewer.canApprove(policies.fromJson(rs.getString(2)), UUID.fromString(rs.getString(3)),
                null, UUID.fromString(rs.getString(4))) ? rs.getString(1) : null, args.toArray())
        .stream().filter(Objects::nonNull).toList();
  }

  public String provincePredicate(UUID actor, String key, List<Object> args) {
    var scope = identities.findPermissionScope(actor, key).orElse(null);
    if (scope == null) return "FALSE";
    if (scope.level() == ProjectDataScope.Level.NATIONAL) return "TRUE";
    var provinces = new HashSet<>(scope.provinceIds());
    if (scope.additionalCityProvince() != null) provinces.add(scope.additionalCityProvince());
    if (scope.level() == ProjectDataScope.Level.CITY)
      identities.findProjectUser(actor).map(ProjectUser::provinceId).ifPresent(provinces::add);
    if (provinces.isEmpty()) return "FALSE";
    provinces.stream().sorted().map(UUID::toString).forEach(args::add);
    return "BIN_TO_UUID(province_id) IN (" + String.join(",", Collections.nCopies(provinces.size(), "?")) + ")";
  }

  public boolean messagePermission(UUID actor, String dimension) {
    return identities.hasPermission(actor, dimension + ":view");
  }

}
