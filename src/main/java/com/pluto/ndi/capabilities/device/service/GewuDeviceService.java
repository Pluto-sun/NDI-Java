package com.pluto.ndi.capabilities.device.service;

import com.pluto.ndi.capabilities.GewuDeploymentService;
import com.pluto.ndi.capabilities.device.domain.DeviceFields;
import com.pluto.ndi.capabilities.device.mapper.GewuDeviceMapper;
import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.*;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class GewuDeviceService {
  private static final Set<String> PROVINCE =
      Set.of("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER", "PROVINCE_INTELLIGENT_LEADER");
  private final GewuDeploymentService parents;
  private final GewuDeviceMapper mapper;
  private final IdentityDirectory identity;
  private final JdbcTemplate jdbc;
  private final DocumentDirectory documents;
  private final AuditWriter audit;
  private final Clock clock;

  public GewuDeviceService(
      GewuDeploymentService parents,
      GewuDeviceMapper mapper,
      IdentityDirectory identity,
      JdbcTemplate jdbc,
      DocumentDirectory documents,
      AuditWriter audit,
      Clock clock) {
    this.parents = parents;
    this.mapper = mapper;
    this.identity = identity;
    this.jdbc = jdbc;
    this.documents = documents;
    this.audit = audit;
    this.clock = clock;
  }

  private static BusinessException invalid(String text) {
    return com.pluto.ndi.capabilities.util.CapabilityErrors.invalid(text);
  }

  public boolean canMaintain(UUID actor, UUID parent) {
    var p = parents.detail(actor, parent);
    var user = identity.findProjectUser(actor).orElseThrow();
    var a = identity.findProjectActor(actor).filter(ProjectActor::enabled).orElseThrow();
    var roles = user.roleCodes();
    return (roles.contains("SYSTEM_ADMIN") || roles.contains("GROUP_REVIEWER"))
        || roles.stream().anyMatch(PROVINCE::contains) && p.provinceId().equals(a.provinceId())
        || roles.contains("CITY_REPORTER") && p.cityId().equals(a.cityId())
        || roles.contains("INTERFACE_REVIEWER")
            && jdbc.queryForObject(
                    "SELECT COUNT(*) FROM identity_reviewer_province WHERE"
                        + " reviewer_id=UUID_TO_BIN(?) AND province_id=UUID_TO_BIN(?)",
                    Long.class,
                    actor.toString(),
                    p.provinceId().toString())
                > 0;
  }

  /** 主列表已完成读取授权，一次读取账号与责任范围，避免逐行重复查目录。 */
  public Map<UUID, Boolean> permissions(UUID actor, List<GewuDeploymentService.Deployment> rows) {
    var a = identity.findProjectActor(actor).filter(ProjectActor::enabled).orElseThrow();
    var roles = identity.findProjectUser(actor).orElseThrow().roleCodes();
    var provinces =
        new HashSet<>(
            jdbc.query(
                "SELECT BIN_TO_UUID(province_id) FROM identity_reviewer_province WHERE"
                    + " reviewer_id=UUID_TO_BIN(?)",
                (rs, n) -> UUID.fromString(rs.getString(1)),
                actor.toString()));
    var result = new HashMap<UUID, Boolean>();
    for (var p : rows)
      result.put(
          p.id(),
          (roles.contains("SYSTEM_ADMIN") || roles.contains("GROUP_REVIEWER"))
              || roles.stream().anyMatch(PROVINCE::contains)
                  && p.provinceId().equals(a.provinceId())
              || roles.contains("CITY_REPORTER") && p.cityId().equals(a.cityId())
              || roles.contains("INTERFACE_REVIEWER") && provinces.contains(p.provinceId()));
    return result;
  }

  private void lockParent(UUID parent) {
    if (jdbc.queryForList(
            "SELECT id FROM capability_gewu_deployment WHERE id=UUID_TO_BIN(?) AND deleted_at IS"
                + " NULL FOR UPDATE",
            parent.toString())
        .isEmpty()) throw com.pluto.ndi.capabilities.util.CapabilityErrors.missing();
  }

  private void lockFileWrite(UUID actor, UUID parent, UUID id) {
    maintain(actor, parent);
    lockParent(parent);
    mapper
        .find(parent, id, true)
        .orElseThrow(() -> com.pluto.ndi.capabilities.util.CapabilityErrors.missing());
  }

  private void maintain(UUID actor, UUID parent) {
    if (!canMaintain(actor, parent))
      throw new BusinessException(com.pluto.ndi.shared.security.SecurityErrorCode.FORBIDDEN);
  }

  public GewuDeviceMapper.Listing list(UUID actor, UUID parent, String month, int page, int size) {
    parents.detail(actor, parent);
    if (page < 0 || page > 100000 || size < 1 || size > 100) throw invalid("分页参数无效");
    return mapper.list(
        parent,
        month == null || month.isBlank() ? null : month(month),
        page,
        size,
        canMaintain(actor, parent));
  }

  public GewuDeviceMapper.Device detail(UUID actor, UUID parent, UUID id) {
    parents.detail(actor, parent);
    return mapper
        .find(parent, id, false)
        .orElseThrow(() -> com.pluto.ndi.capabilities.util.CapabilityErrors.missing());
  }

  private String month(String value) {
    try {
      if (value == null
          || !value.matches("[0-9]{4}-[0-9]{2}")
          || YearMonth.parse(value).getYear() < 1) throw new IllegalArgumentException();
      return YearMonth.parse(value).toString();
    } catch (RuntimeException e) {
      throw invalid("统计月份须为有效 YYYY-MM");
    }
  }

  public GewuDeviceMapper.Device save(
      UUID actor, UUID parent, UUID id, Long version, DeviceFields.Input input) {
    maintain(actor, parent);
    // 锁定主记录，串行化明细维护和主记录删除；不更新主记录汇总字段。
    lockParent(parent);
    parents.detail(actor, parent);
    if (id != null) {
      var old =
          mapper
              .find(parent, id, true)
              .orElseThrow(() -> com.pluto.ndi.capabilities.util.CapabilityErrors.missing());
      if (version == null || old.version() != version)
        throw new BusinessException(CommonErrorCode.CONFLICT);
    }
    var fields = validate(input);
    var key = id == null ? UUID.randomUUID() : id;
    mapper.save(parent, key, actor, month(input.month()), fields, clock.instant(), id == null);
    audit.record(
        actor,
        "GEWU_DEVICE",
        key,
        id == null ? "CREATED" : "UPDATED",
        Map.of("deploymentId", parent, "fields", fields));
    return detail(actor, parent, key);
  }

  @Transactional(readOnly=true, noRollbackFor=BusinessException.class)
  public Map<String, String> validate(DeviceFields.Input input) {
    if (input == null
        || input.fields() == null
        || !DeviceFields.FIELDS.containsAll(input.fields().keySet())) throw invalid("设备字段无效");
    var fields = new LinkedHashMap<String, String>();
    var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
    errors.get("统计月份", () -> month(input.month()));
    for (var key : DeviceFields.FIELDS) {
      var value = Objects.toString(input.fields().get(key), "").strip();
      int limit = key.equals("物模型 TDL") ? 2000 : 500;
      if (value.length() > limit) errors.add(key, "最多" + limit + "字");
      if (DeviceFields.REQUIRED.contains(key) && value.isBlank()) errors.add(key, "必填");
      if (DeviceFields.COUNTS.contains(key)
          && (!value.matches("[0-9]+")
              || new java.math.BigInteger(value).signum() <= 0
              || new java.math.BigInteger(value)
                      .compareTo(java.math.BigInteger.valueOf(Integer.MAX_VALUE))
                  > 0)) errors.add(key, "须为 1–2147483647 的正整数");
      if (key.equals("设备是否可直接连网") && !List.of("是", "否").contains(value))
        errors.add(key, "须为是或否");
      fields.put(key, value);
    }
    errors.throwIfAny(GewuDeviceService::invalid);
    return fields;
  }

  public void delete(UUID actor, UUID parent, UUID id, long version) {
    maintain(actor, parent);
    var old =
        mapper
            .find(parent, id, true)
            .orElseThrow(() -> com.pluto.ndi.capabilities.util.CapabilityErrors.missing());
    if (old.version() != version) throw new BusinessException(CommonErrorCode.CONFLICT);
    for (var scope : List.of("GEWU_DEVICE_PHOTO", "GEWU_DEVICE_MATERIAL"))
      documents.deleteScope(scope, id);
    mapper.delete(id);
    audit.record(actor, "GEWU_DEVICE", id, "DELETED", Map.of("deploymentId", parent));
  }

  private String scope(String kind) {
    if (!Set.of("PHOTO", "MATERIAL").contains(kind)) throw invalid("附件分类无效");
    return "GEWU_DEVICE_" + kind;
  }

  public List<DocumentSummary> files(UUID actor, UUID parent, UUID id, String kind) {
    detail(actor, parent, id);
    return documents.listAvailable(scope(kind), id);
  }

  public UploadIntent upload(UUID actor, UUID parent, UUID id, String kind, UploadCommand input) {
    lockFileWrite(actor, parent, id);
    String scope = scope(kind);
    if (input == null || input.byteSize() > 10L * 1024 * 1024) throw invalid("单文件最多 10 MB");
    if (kind.equals("PHOTO")
        && !Set.of("image/png", "image/jpeg").contains(Objects.toString(input.mediaType(), "")))
      throw invalid("照片仅支持 PNG 或 JPEG");
    return documents.beginUpload(
        scope,
        id,
        actor,
        new UploadCommand(
            scope, input.originalName(), input.mediaType(), input.byteSize(), input.sha256Hex()));
  }

  public DocumentSummary complete(UUID actor, UUID parent, UUID id, String kind, UUID doc) {
    lockFileWrite(actor, parent, id);
    var result = documents.completeUpload(scope(kind), id, actor, doc);
    audit.record(
        actor, "GEWU_DEVICE", id, "ATTACHMENT_UPLOADED", Map.of("documentId", doc, "kind", kind));
    return result;
  }

  public DownloadIntent download(UUID actor, UUID parent, UUID id, String kind, UUID doc) {
    detail(actor, parent, id);
    return documents.download(scope(kind), id, doc);
  }

  public void remove(UUID actor, UUID parent, UUID id, String kind, UUID doc) {
    lockFileWrite(actor, parent, id);
    documents.delete(scope(kind), id, doc);
    audit.record(
        actor, "GEWU_DEVICE", id, "ATTACHMENT_REMOVED", Map.of("documentId", doc, "kind", kind));
  }
}
