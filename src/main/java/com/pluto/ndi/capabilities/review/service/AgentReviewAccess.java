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
    return roles(actor).stream()
        .anyMatch(
            r ->
                PROVINCE.contains(r)
                    || Set.of("SYSTEM_ADMIN", "DS_INTELLIGENCE", "INTERFACE_REVIEWER").contains(r));
  }

  public void require(UUID actor) {
    if (!hasAccess(actor)) throw forbidden();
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
    if (!role(actor, "INTERFACE_REVIEWER") || province != null && !responsible(actor, province))
      throw forbidden();
  }

  public void importAccess(UUID actor) {
    if (!role(actor, "SYSTEM_ADMIN") && !role(actor, "INTERFACE_REVIEWER")) throw forbidden();
  }

  public void read(UUID actor, Entry entry) {
    require(actor);
    if (role(actor, "SYSTEM_ADMIN") || role(actor, "DS_INTELLIGENCE")) return;
    if (role(actor, "INTERFACE_REVIEWER")
        && (responsible(actor, entry.provinceId())
            || entry.provinceId() == null && entry.createdBy().equals(actor))) return;
    var a = identities.findProjectActor(actor).orElseThrow();
    if (entry.status().equals("REVIEWED")
        && Objects.equals(a.provinceId(), entry.provinceId())
        && roles(actor).stream().anyMatch(PROVINCE::contains)) return;
    throw forbidden();
  }

  /** SQL 在分页和聚合前统一限定读取范围，角色授权按并集计算。 */
  public String predicate(UUID actor, List<Object> args) {
    return "(deleted_at IS NULL AND (" + visiblePredicate(actor, args) + "))";
  }

  private String visiblePredicate(UUID actor, List<Object> args) {
    require(actor);
    if (role(actor, "SYSTEM_ADMIN") || role(actor, "DS_INTELLIGENCE")) return "1=1";
    var parts = new ArrayList<String>();
    if (role(actor, "INTERFACE_REVIEWER")) {
      parts.add(
          "(province_id IN (SELECT province_id FROM identity_reviewer_province WHERE"
              + " reviewer_id=UUID_TO_BIN(?)) OR (province_id IS NULL AND"
              + " created_by=UUID_TO_BIN(?)))");
      args.add(actor.toString());
      args.add(actor.toString());
    }
    if (roles(actor).stream().anyMatch(PROVINCE::contains)) {
      parts.add("(status='REVIEWED' AND province_id=UUID_TO_BIN(?))");
      args.add(
          Objects.toString(identities.findProjectActor(actor).orElseThrow().provinceId(), null));
    }
    return "(" + String.join(" OR ", parts) + ")";
  }

  public List<ProjectUser> reviewers() {
    return identities.findEnabledProjectUsers().stream()
        .filter(u -> u.roleCodes().contains("DS_INTELLIGENCE"))
        .toList();
  }
}
