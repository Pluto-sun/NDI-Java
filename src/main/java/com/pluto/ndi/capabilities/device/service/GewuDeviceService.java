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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class GewuDeviceService {
  private final GewuDeploymentService parents;
  private final GewuDeviceMapper mapper;
  private final RolePermissionService grants;
  private final DocumentDirectory documents;
  private final AuditWriter audit;
  private final Clock clock;

  public GewuDeviceService(
      GewuDeploymentService parents,
      GewuDeviceMapper mapper,
      RolePermissionService grants,
      DocumentDirectory documents,
      AuditWriter audit,
      Clock clock) {
    this.parents = parents;
    this.mapper = mapper;
    this.grants = grants;
    this.documents = documents;
    this.audit = audit;
    this.clock = clock;
  }

  private static BusinessException invalid(String text) {
    return com.pluto.ndi.capabilities.util.CapabilityErrors.invalid(text);
  }

  public boolean canMaintain(UUID actor, UUID parent) {
    return allows(actor, parents.deviceParent(parent, false), "edit");
  }

  public boolean canDelete(UUID actor, UUID parent) {
    return allows(actor, parents.deviceParent(parent, false), "delete");
  }

  private boolean allows(UUID actor, GewuDeploymentService.Deployment parent, String action) {
    return grants.scope(actor, "capability.gewu_devices:" + action).contains(parent.provinceId(), parent.cityId());
  }

  private void requireParent(UUID actor, UUID parent, String action, boolean lock) {
    grants.require(actor, "capability.gewu_devices:" + action);
    if (!allows(actor, parents.deviceParent(parent, lock), action)) throw RolePermissionService.forbidden();
  }

  /** 主列表已完成读取授权，一次读取设备动作的授权范围。 */
  public Map<UUID, Boolean> permissions(UUID actor, List<GewuDeploymentService.Deployment> rows) {
    var scope = grants.scope(actor, "capability.gewu_devices:edit");
    var result = new HashMap<UUID, Boolean>();
    for (var parent : rows) result.put(parent.id(), scope.contains(parent.provinceId(), parent.cityId()));
    return result;
  }

  private void lockFileWrite(UUID actor, UUID parent, UUID id) {
    requireParent(actor, parent, "edit", true);
    existing(parent, id, true);
  }

  public GewuDeviceMapper.Listing list(UUID actor, UUID parent, String month, int page, int size) {
    requireParent(actor, parent, "view", false);
    if (page < 0 || page > 100000 || size < 1 || size > 100) throw invalid("分页参数无效");
    return mapper.list(parent, month == null || month.isBlank() ? null : month(month), page, size,
        canMaintain(actor, parent), canDelete(actor, parent));
  }

  public GewuDeviceMapper.Device detail(UUID actor, UUID parent, UUID id) {
    requireParent(actor, parent, "view", false);
    return existing(parent, id, false);
  }

  private GewuDeviceMapper.Device existing(UUID parent, UUID id, boolean lock) {
    return mapper.find(parent, id, lock)
        .orElseThrow(com.pluto.ndi.capabilities.util.CapabilityErrors::missing);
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
    return save(actor, parent, id, version, input, "edit");
  }

  public UUID saveImported(UUID actor, UUID parent, DeviceFields.Input input) {
    return save(actor, parent, null, null, input, "import").id();
  }

  private GewuDeviceMapper.Device save(
      UUID actor, UUID parent, UUID id, Long version, DeviceFields.Input input, String action) {
    requireParent(actor, parent, action, true);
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
    return existing(parent, key, false);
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

  public void delete(UUID actor, UUID id, long version) {
    grants.require(actor, "capability.gewu_devices:delete");
    var parent = mapper.parentId(id).orElseThrow(com.pluto.ndi.capabilities.util.CapabilityErrors::missing);
    delete(actor, parent, id, version);
  }

  public void delete(UUID actor, UUID parent, UUID id, long version) {
    requireParent(actor, parent, "delete", true);
    var old = existing(parent, id, true);
    if (old.version() != version) throw new BusinessException(CommonErrorCode.CONFLICT);
    for (var scope : List.of("GEWU_DEVICE_PHOTO", "GEWU_DEVICE_MATERIAL"))
      documents.deleteScope(scope, id);
    mapper.delete(parent, id, version, actor, clock.instant());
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
