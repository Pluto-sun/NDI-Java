package com.pluto.ndi.capabilities.review.service;

import static com.pluto.ndi.identity.dto.ApprovalOperationType.AGENT_REVIEW;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import static com.pluto.ndi.capabilities.util.CapabilityErrors.*;

import com.pluto.ndi.capabilities.review.domain.AgentReviewFields;
import com.pluto.ndi.capabilities.review.domain.AgentReviewFields.*;
import com.pluto.ndi.capabilities.review.mapper.AgentReviewMapper;
import com.pluto.ndi.capabilities.review.mapper.AgentReviewMapper.Entry;
import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.filter.ListSorting;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class AgentReviewService {
  private static final String SCOPE = "AGENT_REVIEW_MATERIAL";
  private final AgentReviewMapper store;
  private final ApprovalPolicyService policies;
  private final AgentReviewAccess access;
  private final OrganizationDirectory organizations;
  private final DocumentDirectory documents;
  private final AuditWriter audit;
  private final Clock clock;
  private final ListSorting sorting;

  @Autowired
  public AgentReviewService(
      AgentReviewMapper store,
      AgentReviewAccess access,
      ApprovalPolicyService policies,
      OrganizationDirectory organizations,
      DocumentDirectory documents,
      AuditWriter audit,
      Clock clock,
      ListSorting sorting) {
    this.store = store;
    this.access = access;
    this.policies = policies;
    this.organizations = organizations;
    this.documents = documents;
    this.audit = audit;
    this.clock = clock;
    this.sorting = sorting;
  }

  public AgentReviewService(
      AgentReviewMapper store,
      AgentReviewAccess access,
      ApprovalPolicyService policies,
      OrganizationDirectory organizations,
      DocumentDirectory documents,
      AuditWriter audit,
      Clock clock) {
    this(store, access, policies, organizations, documents, audit, clock, null);
  }

  public record View(
      Entry entry,
      boolean materialSubmitted,
      boolean canEdit,
      boolean canReview,
      List<DocumentSummary> materials,
      List<Map<String, Object>> history) {}

  private boolean editable(UUID actor, Entry e) {
    return (e.status().equals("DRAFT") || e.status().equals("RETURNED"))
        && access.coversRecord(actor, e, "edit");
  }

  private boolean reviewable(UUID actor, Entry e) {
    return access.canApprove(actor, e);
  }

  private Entry find(UUID actor, UUID id, boolean lock) {
    var e = store.find(id, lock).orElseThrow(() -> missing());
    access.read(actor, e);
    return deletionPermission(actor, e);
  }

  private Entry deletionPermission(UUID actor, Entry e) {
    return e.withCanDeleteDraft(e.status().equals("DRAFT") && access.coversRecord(actor, e, "delete"));
  }

  public View detail(UUID actor, UUID id) {
    return view(actor, find(actor, id, false));
  }

  private View view(UUID actor, Entry e) {
    var id = e.id();
    var files = documents.listAvailable(SCOPE, id);
    return new View(
        e,
        !files.isEmpty(),
        editable(actor, e),
        reviewable(actor, e),
        files,
        store
            .jdbc()
            .queryForList(
                "SELECT BIN_TO_UUID(actor_id) actor,action,detail,created_at FROM"
                    + " capability_review_event WHERE review_id=UUID_TO_BIN(?) ORDER BY"
                    + " created_at,id",
                id.toString()));
  }

  public Map<String, Object> reference(UUID actor) {
    return reference(actor, "view");
  }

  public Map<String, Object> reference(UUID actor, String action) {
    access.require(actor, action);
    return Map.of(
        "provinces",
        organizations.findEnabledProvinces().stream()
            .filter(p -> access.coversProvince(actor, p.id(), action)).toList(),
        "canCreate",
        access.has(actor, "create"),
        "canImport",
        access.has(actor, "import"),
        "applicationFields",
        AgentReviewFields.APPLICATION,
        "reviewFields",
        AgentReviewFields.REVIEW,
        "options",
        AgentReviewFields.OPTIONS);
  }

  public record Listing(
      List<Entry> items, long totalElements, int totalPages, int page, int size) {}

  public Listing list(UUID actor, String view, UUID province, String search, int page, int size) {
    return list(actor, view, province, search, page, size, null, null, "view");
  }

  public Listing list(
      UUID actor,
      String view,
      UUID province,
      String search,
      int page,
      int size,
      String sortField,
      String sortDirection) {
    return list(actor, view, province, search, page, size, sortField, sortDirection, "view");
  }

  public Listing exportRows(UUID actor, String view, UUID province, String search, int page, int size,
      String sortField, String sortDirection) {
    return list(actor, view, province, search, page, size, sortField, sortDirection, "export");
  }

  private Listing list(
      UUID actor,
      String view,
      UUID province,
      String search,
      int page,
      int size,
      String sortField,
      String sortDirection,
      String action) {
    if (page < 0 || page > 100000 || size < 1 || size > 100 || search.length() > 500)
      throw invalid("查询参数无效");
    var args = new ArrayList<Object>();
    String where;
    if (view.equals("PENDING_REVIEW")) {
      where = " WHERE " + access.pendingPredicate(actor, args);
      if ("export".equals(action)) where += " AND (" + access.predicate(actor, args, action) + ")";
    } else where = " WHERE " + access.predicate(actor, args, action);
    where +=
        switch (view) {
          case "REVIEWED" -> " AND status='REVIEWED'";
          case "DRAFT" -> " AND status IN ('DRAFT','RETURNED')";
          case "PENDING_REVIEW" -> "";
          default -> throw invalid("视图无效");
        };
    if (province != null) {
      where += " AND province_id=UUID_TO_BIN(?)";
      args.add(province.toString());
    }
    if (!search.isBlank()) {
      where +=
          " AND (contract_no LIKE ? ESCAPE '!' OR"
              + " JSON_UNQUOTE(JSON_EXTRACT(application,'$.\"智能体应用项目名称\"')) LIKE ? ESCAPE '!')";
      String pattern =
          "%" + search.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
      args.add(pattern);
      args.add(pattern);
    }
    String order = sorting == null ? "updated_at DESC,id"
        : sorting.sql("AGENT_REVIEWS", sortField, sortDirection, "updated_at DESC,id", "id");
    long total;
    if (view.equals("PENDING_REVIEW")) {
      var ids = access.pendingIds(actor, where, args);
      total = ids.size();
      args.clear();
      if (ids.isEmpty()) {
        where = " WHERE FALSE";
      } else {
        args.addAll(ids);
        where = " WHERE id IN ("
            + String.join(",", Collections.nCopies(ids.size(), "UUID_TO_BIN(?)")) + ")";
      }
      args.add(size);
      args.add((long) page * size);
    } else {
      total = store.jdbc().queryForObject(
          "SELECT COUNT(*) FROM capability_agent_review" + where, Long.class, args.toArray());
      args.add(size);
      args.add((long) page * size);
    }
    return new Listing(
        store
            .jdbc()
            .query(
                AgentReviewMapper.SELECT + where + " ORDER BY " + order + " LIMIT ? OFFSET ?",
                (rs, n) -> deletionPermission(actor, store.row(rs, n)),
                args.toArray()),
        total,
        (int) ((total + size - 1) / size),
        page,
        size);
  }

  public Map<String, String> validateApplication(
      UUID actor, Input input, boolean complete, boolean importing) {
    if (input == null
        || input.fields() == null
        || !AgentReviewFields.APPLICATION.containsAll(input.fields().keySet()))
      throw invalid("申请字段无效，不能填写评审结果或材料状态");
    var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
    if (importing) access.requireApplication(actor, input.provinceId(), "import");
    if (input.provinceId() != null && organizations.findEnabledProvinces().stream().noneMatch(p -> p.id().equals(input.provinceId()))) errors.add("省分","未启用");
    if (complete && input.provinceId() == null) errors.add("省分","必填或无法匹配");
    var fields = new LinkedHashMap<String, String>();
    for (var key : AgentReviewFields.APPLICATION) {
      if (key.equals("省分")) continue;
      try {
      String v = Objects.toString(input.fields().get(key), "").strip();
      int max = key.equals("合同编号") ? 255 : 500;
      if (v.length() > max) throw invalid(key + "最多" + max + "字");
      if (complete && v.isBlank()) throw invalid(key + "必填");
      if (key.equals("项目状态") && !v.isBlank() && !AgentReviewFields.OPTIONS.get(key).contains(v))
        throw invalid("项目状态无效");
      if (key.equals("申请认定金额（万元）") && !v.isBlank()) v = money(v, key).toPlainString();
      fields.put(key, v);
      } catch (com.pluto.ndi.shared.web.BusinessException | IllegalArgumentException failure) { errors.add(key,failure.getMessage()); }
    }
    errors.throwIfAny(com.pluto.ndi.capabilities.util.CapabilityErrors::invalid);
    return fields;
  }

  private BigDecimal money(String value, String label) {
    try {
      if (value == null || !value.matches("[0-9]+(?:\\.[0-9]+)?"))
        throw new IllegalArgumentException();
      var amount = new BigDecimal(value);
      if (amount.scale() > 6) amount = amount.setScale(6, java.math.RoundingMode.DOWN);
      if (amount.signum() <= 0 || amount.precision() - amount.scale() > 16)
        throw new IllegalArgumentException();
      return amount;
    } catch (RuntimeException e) {
      throw invalid(label + "须大于 0，最多16位整数，小数超过6位自动截断");
    }
  }

  public Map<String, String> validateResult(Conclusion body, Map<String, String> app) {
    return validateResult(body, app, false);
  }

  private Map<String, String> validateResult(Conclusion body, Map<String, String> app, boolean unified) {
    if (body == null) throw invalid("请填写评审结果");
    var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
    if (!List.of("是","否").contains(Objects.toString(body.passed(),""))) errors.add("是否通过评阅","须为是或否");
    if (!unified && !List.of("待开发","开发中","已上线").contains(Objects.toString(body.agentStatus(),""))) errors.add("智能体状态","选项无效");
    String explanation=Objects.toString(body.explanation(),"").strip();
    if(explanation.length()>2000) errors.add("评审说明","最多2000字");
    String value=Objects.toString(body.amount(),"").strip();
    if("否".equals(body.passed()) && !value.isBlank()) {
      try {
        if (!value.matches("[0-9]+(?:\\.[0-9]+)?") || new BigDecimal(value).setScale(6, java.math.RoundingMode.DOWN).signum() != 0)
          errors.add("认定金额","未通过时须为空或0");
        else value = "0";
      } catch (RuntimeException failure) { errors.add("认定金额","未通过时须为空或0"); }
    }
    if("是".equals(body.passed())) {
        final var rawAmount = value;
        var amount=errors.get("认定金额",()->money(rawAmount,"认定金额"));
        if(amount != null) value = amount.toPlainString();
        if(amount!=null && app.get("申请认定金额（万元）")!=null) {
            try { if(amount.compareTo(money(app.get("申请认定金额（万元）"),"申请认定金额"))>0) errors.add("认定金额","不能超过申请认定金额"); }
            catch(com.pluto.ndi.shared.web.BusinessException ignored) { /* 申请金额无效时，不继续依赖性比较。 */ }
        }
    }
    errors.throwIfAny(com.pluto.ndi.capabilities.util.CapabilityErrors::invalid);
    return Map.of(
        "是否通过评阅",
        body.passed(),
        "智能体状态",
        body.agentStatus(),
        "评审说明",
        explanation,
        "认定金额（万元）",
        value);
  }

  public boolean duplicate(String contract, UUID except) {
    return store.duplicate(
        contract == null || contract.isBlank() ? null : contract.strip(), except);
  }

  public View save(UUID actor, UUID id, Long version, Input input) {
    String action = id == null ? "create" : "edit";
    access.requireApplication(actor, input == null ? null : input.provinceId(), action);
    Entry old = id == null ? null : find(actor, id, true);
    if (old != null && (!editable(actor, old))) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (old != null && (version == null || version != old.version())) throw conflict();
    var fields = validateApplication(actor, input, false, false);
    var key = id == null ? UUID.randomUUID() : id;
    persist(
        actor,
        key,
        old,
        input.provinceId(),
        fields,
        Map.of(),
        old == null ? "DRAFT" : old.status(),
        false,
        null);
    return detail(actor, key);
  }

  public void deleteDraft(UUID actor, UUID id, long version) {
    if (!deleteDraftUnlessPending(actor, id, version)) throw conflict();
  }

  public boolean deleteDraftUnlessPending(UUID actor, UUID id, long version) {
    access.require(actor, "delete");
    var entry = store.find(id, true).orElseThrow(() -> missing());
    if (!access.coversRecord(actor, entry, "delete"))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (entry.version() != version) throw conflict();
    if (entry.status().equals("PENDING_REVIEW")) return false;
    if (!entry.status().equals("DRAFT")) throw conflict();
    documents.deleteScope(SCOPE, id);
    store.deleteDraft(id, actor, clock.instant());
    event(
        actor,
        id,
        "DRAFT_DELETED",
        Map.of("application", entry.fields(), "previousVersion", entry.version()));
    return true;
  }

  private void persist(
      UUID actor,
      UUID id,
      Entry old,
      UUID province,
      Map<String, String> app,
      Map<String, String> result,
      String status,
      boolean historical,
      UUID task) {
    String contract = app.get("合同编号");
    if (contract != null && contract.isBlank()) contract = null;
    if (duplicate(contract, id)) throw invalid("合同编号已存在");
    var now = java.sql.Timestamp.from(clock.instant());
    try {
      if (old == null)
        store
            .jdbc()
            .update(
                "INSERT INTO"
                    + " capability_agent_review(id,province_id,contract_no,status,application,review_result,created_by,created_at,updated_at,historical_import,import_task_id)"
                    + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,?,CAST(? AS JSON),CAST(? AS"
                    + " JSON),UUID_TO_BIN(?),?,?,?,UUID_TO_BIN(?))",
                id.toString(),
                province == null ? null : province.toString(),
                contract,
                status,
                store.encode(app),
                store.encode(result),
                actor.toString(),
                now,
                now,
                historical,
                task == null ? null : task.toString());
      else
        store
            .jdbc()
            .update(
                "UPDATE capability_agent_review SET"
                    + " province_id=UUID_TO_BIN(?),contract_no=?,application=CAST(? AS"
                    + " JSON),updated_at=?,version_no=version_no+1 WHERE id=UUID_TO_BIN(?)",
                province == null ? null : province.toString(),
                contract,
                store.encode(app),
                now,
                id.toString());
    } catch (org.springframework.dao.DuplicateKeyException e) {
      throw invalid("合同编号已存在");
    }
    store
        .jdbc()
        .update(
            "UPDATE capability_agent_review SET application_amount=?,recognized_amount=? WHERE"
                + " id=UUID_TO_BIN(?)",
            app.get("申请认定金额（万元）").isBlank() ? null : new BigDecimal(app.get("申请认定金额（万元）")),
            result.get("认定金额（万元）") == null || result.get("认定金额（万元）").isBlank()
                ? null
                : new BigDecimal(result.get("认定金额（万元）")),
            id.toString());
    event(
        actor,
        id,
        old == null
            ? (historical ? "HISTORICAL_IMPORTED" : "DRAFT_CREATED")
            : "APPLICATION_UPDATED",
        Map.of(
            "application",
            app,
            "result",
            result,
            "historical",
            historical,
            "importTask",
            Objects.toString(task, "")));
  }

  private void event(UUID actor, UUID id, String action, Object data) {
    store.event(id, actor, action, data, clock.instant());
    audit.record(actor, "AGENT_REVIEW", id, action, Map.of("detail", data));
  }

  private Entry versioned(UUID actor, UUID id, long version) {
    var e = find(actor, id, true);
    if (e.version() != version) throw conflict();
    return e;
  }

  public View submit(UUID actor, UUID id, long version) {
    var e = versioned(actor, id, version);
    if (!access.canInitiate(actor, e)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    validateApplication(actor, new Input(e.provinceId(), e.fields()), true, false);
    boolean direct = policies.isExempt(actor, AGENT_REVIEW);
    var snapshot = direct ? null : policies.resolvePolicySnapshot(actor, AGENT_REVIEW);
    String amount = e.fields().get("申请认定金额（万元）");
    var result = direct ? Map.of("是否通过评阅", "是", "认定金额（万元）", amount,
        "评审说明", "免审通过", "智能体状态", "") : Map.<String, String>of();
    store.jdbc().update("""
        UPDATE capability_agent_review SET status=?,submitted_by=UUID_TO_BIN(?),
            approver_policy_json=?,review_result=?,recognized_amount=?,version_no=version_no+1,updated_at=?
        WHERE id=UUID_TO_BIN(?)
        """, direct ? "REVIEWED" : "PENDING_REVIEW", actor.toString(), policies.toJson(snapshot),
        store.encode(result), direct ? new BigDecimal(amount) : null,
        java.sql.Timestamp.from(clock.instant()), id.toString());
    store.event(id, actor, "SUBMITTED", e.fields(), clock.instant());
    if (direct) {
      event(actor, id, "REVIEWED", result);
    } else {
      audit.record(actor, "AGENT_REVIEW", id, "SUBMITTED", Map.of("version", version));
      for (var user : policies.listCandidateApprovers(AGENT_REVIEW, actor, e.provinceId(), null, snapshot))
        if (access.hasAccess(user.id()) && access.messagePermission(user.id(), "approvals"))
          store.notice(id, user.id(), "SUBMITTED", clock.instant());
    }
    return detail(actor, id);
  }

  public void withdraw(UUID actor, UUID id) {
    var entry = store.find(id, true).orElseThrow(() -> missing());
    if (!actor.equals(entry.submittedBy()))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (!"PENDING_REVIEW".equals(entry.status())) throw conflict();
    access.read(actor, entry);
    if (!access.approvalScope(actor, entry.provinceId()))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (!store.withdraw(id, entry.version(), clock.instant())) throw conflict();
    event(actor, id, "WITHDRAWN", Map.of("version", entry.version()));
  }

  // The unified decision has no status or amount override. Like direct review, accept the
  // requested amount without asserting a development milestone on the applicant's behalf.
  public void decideWorkflow(UUID actor, UUID id, boolean approved, String opinion) {
    var entry = store.find(id, false).orElseThrow(() -> missing());
    if (!reviewable(actor, entry)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (!approved) {
      returnToApplicant(actor, id, entry.version(), opinion);
      return;
    }
    var amount = money(entry.fields().get("申请认定金额（万元）"), "申请认定金额");
    finishLocked(actor, id, entry.version(), new Conclusion("是", "", opinion, amount.toPlainString()), true);
  }

  public View finish(UUID actor, UUID id, long version, Conclusion body) {
    return finishLocked(actor, id, version, body, false);
  }

  private View finishLocked(UUID actor, UUID id, long version, Conclusion body, boolean unified) {
    var e = store.find(id, true).orElseThrow(() -> missing());
    if (e.version() != version) throw conflict();
    if (!reviewable(actor, e)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    var result = validateResult(body, e.fields(), unified);
    store
        .jdbc()
        .update(
            "UPDATE capability_agent_review SET status='REVIEWED',review_result=CAST(? AS"
                + " JSON),version_no=version_no+1,updated_at=? WHERE id=UUID_TO_BIN(?)",
            store.encode(result),
            java.sql.Timestamp.from(clock.instant()),
            id.toString());
    store
        .jdbc()
        .update(
            "UPDATE capability_agent_review SET recognized_amount=? WHERE id=UUID_TO_BIN(?)",
            result.get("认定金额（万元）").isBlank() ? null : new BigDecimal(result.get("认定金额（万元）")),
            id.toString());
    store.event(id, actor, "REVIEWED", result, clock.instant());
    audit.record(actor, "AGENT_REVIEW", id, "是".equals(body.passed()) ? "APPROVED" : "REJECTED",
            Map.of("detail", result));
    store.notice(id, e.submittedBy(), "REVIEWED", clock.instant());
    return view(actor, store.find(id, false).orElseThrow(() -> missing()));
  }

  public View returnToApplicant(UUID actor, UUID id, long version, String reason) {
    var e = store.find(id, true).orElseThrow(() -> missing());
    if (e.version() != version) throw conflict();
    if (!reviewable(actor, e)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (reason == null || reason.isBlank() || reason.strip().length() > 2000)
      throw invalid("退回意见必填，最多 2000 字");
    store
        .jdbc()
        .update(
            "UPDATE capability_agent_review SET"
                + " status='RETURNED',version_no=version_no+1,updated_at=? WHERE id=UUID_TO_BIN(?)",
            java.sql.Timestamp.from(clock.instant()),
            id.toString());
    event(actor, id, "RETURNED", Map.of("reason", reason.strip()));
    store.notice(id, e.submittedBy(), "RETURNED", clock.instant());
    return view(actor, store.find(id, false).orElseThrow(() -> missing()));
  }

  public record ImportValue(
      Input input,
      Map<String, String> application,
      Map<String, String> result,
      boolean historical) {}

  @Transactional(noRollbackFor = com.pluto.ndi.shared.web.BusinessException.class)
  public ImportValue validateImport(UUID actor, Map<String, String> cells, boolean admin) {
    access.importAccess(actor);
    if (admin && !access.role(actor, "SYSTEM_ADMIN")) throw forbidden();
    String province = cells.get("省分");
    var p =
        organizations.findEnabledProvinceByName(province)
            .orElse(null);
    var app = new LinkedHashMap<String, String>();
    AgentReviewFields.APPLICATION.forEach(
        k -> {
          if (!k.equals("省分")) app.put(k, Objects.toString(cells.get(k), ""));
        });
    var input = new Input(p == null ? null : p.id(), app);
    var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
    var normalized = errors.get("申请信息", () -> validateApplication(actor, input, true, true));
    boolean has =
        AgentReviewFields.REVIEW.stream()
            .anyMatch(k -> !Objects.toString(cells.get(k), "").isBlank());
    if (has && !admin) throw forbidden();
    var result =
        has
            ? errors.get("评审信息", () -> validateResult(
                new Conclusion(
                    cells.get("是否通过评阅"),
                    cells.get("智能体状态"),
                    cells.get("评审说明"),
                    cells.get("认定金额（万元）")),
                normalized == null ? Map.of() : normalized))
            : Map.<String, String>of();
    errors.throwIfAny(com.pluto.ndi.capabilities.util.CapabilityErrors::invalid);
    return new ImportValue(input, normalized, result, has);
  }

  public UUID imported(UUID actor, ImportValue value, UUID task) {
    access.requireApplication(actor, value.input().provinceId(), "import");
    var id = UUID.randomUUID();
    persist(
        actor,
        id,
        null,
        value.input().provinceId(),
        value.application(),
        value.result(),
        value.historical() ? "REVIEWED" : "DRAFT",
        value.historical(),
        task);
    return id;
  }

  private Entry materialEdit(UUID actor, UUID id) {
    var e = find(actor, id, true);
    if (!editable(actor, e)) throw forbidden();
    return e;
  }

  public UploadIntent upload(UUID actor, UUID id, UploadCommand input) {
    materialEdit(actor, id);
    var intent = documents.beginUpload(
        SCOPE,
        id,
        actor,
        new UploadCommand(
            SCOPE, input.originalName(), input.mediaType(), input.byteSize(), input.sha256Hex()));
    audit.record(actor, "AGENT_REVIEW", id, "MATERIAL_UPLOAD_STARTED", Map.of("documentId", intent.documentId()));
    return intent;
  }

  public View complete(UUID actor, UUID id, UUID document) {
    materialEdit(actor, id);
    documents.completeUpload(SCOPE, id, actor, document);
    touch(id);
    event(actor, id, "MATERIAL_UPLOADED", Map.of("documentId", document));
    return detail(actor, id);
  }

  public void remove(UUID actor, UUID id, UUID document) {
    materialEdit(actor, id);
    documents.delete(SCOPE, id, document);
    touch(id);
    event(actor, id, "MATERIAL_REMOVED", Map.of("documentId", document));
  }

  private void touch(UUID id) {
    store
        .jdbc()
        .update(
            "UPDATE capability_agent_review SET updated_at=?,version_no=version_no+1 WHERE"
                + " id=UUID_TO_BIN(?)",
            java.sql.Timestamp.from(clock.instant()),
            id.toString());
  }

  public DownloadIntent download(UUID actor, UUID id, UUID document) {
    find(actor, id, false);
    return documents.download(SCOPE, id, document);
  }

  public List<Map<String, Object>> notices(UUID actor) {
    if (!access.messagePermission(actor, "notifications"))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (!access.hasAccess(actor)) return List.of();
    var args = new ArrayList<Object>();
    String scope = access.predicate(actor, args) + " AND " + access.provincePredicate(actor, "notifications:view", args);
    args.add(0, actor.toString());
    return store
        .jdbc()
        .queryForList(
            "SELECT BIN_TO_UUID(n.id) id,BIN_TO_UUID(n.review_id)"
                + " reviewId,n.kind,n.created_at,n.read_at FROM capability_review_notice n WHERE"
                + " n.recipient_id=UUID_TO_BIN(?) AND n.review_id IN (SELECT id FROM"
                + " capability_agent_review WHERE "
                + scope
                + ") ORDER BY n.created_at DESC,n.id LIMIT 100",
            args.toArray());
  }

  public Map<String, Long> counts(UUID actor) {
    long unread = 0;
    long pending = 0;
    if (access.messagePermission(actor, "notifications") && access.hasAccess(actor)) {
      var args = new ArrayList<Object>();
      args.add(actor.toString());
      String scope = access.predicate(actor, args) + " AND " + access.provincePredicate(actor, "notifications:view", args);
      unread = store.jdbc().queryForObject(
          "SELECT COUNT(*) FROM capability_review_notice n WHERE n.recipient_id=UUID_TO_BIN(?)"
              + " AND n.read_at IS NULL AND n.review_id IN (SELECT id FROM capability_agent_review WHERE " + scope + ")",
          Long.class, args.toArray());
    }
    if (access.messagePermission(actor, "approvals")) {
      var args = new ArrayList<Object>();
      String scope = access.pendingPredicate(actor, args);
      pending = access.pendingIds(actor, " WHERE " + scope, args).size();
    }
    return Map.of("unread", unread, "pending", pending);
  }

  public void readNotice(UUID actor, UUID notice) {
    if (!access.messagePermission(actor, "notifications"))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (!access.hasAccess(actor)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    var args = new ArrayList<Object>();
    args.add(notice.toString());
    args.add(actor.toString());
    String scope = access.predicate(actor, args) + " AND " + access.provincePredicate(actor, "notifications:view", args);
    var ids = store.jdbc().query(
        "SELECT n.id FROM capability_review_notice n WHERE n.id=UUID_TO_BIN(?) AND n.recipient_id=UUID_TO_BIN(?)"
            + " AND n.review_id IN (SELECT id FROM capability_agent_review WHERE " + scope + ")",
        (rs, row) -> rs.getBytes(1), args.toArray());
    if (ids.isEmpty()) throw missing();
    if (store.jdbc().update(
            "UPDATE capability_review_notice SET read_at=? WHERE read_at IS NULL AND id=UUID_TO_BIN(?)",
            java.sql.Timestamp.from(clock.instant()), notice.toString()) > 0)
      audit.record(actor, "AGENT_NOTIFICATION", notice, "MARK_READ", Map.of());
  }
}
