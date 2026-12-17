package com.pluto.ndi.capabilities.archive.service;

import com.pluto.ndi.capabilities.archive.domain.GewuArchive;
import com.pluto.ndi.capabilities.archive.mapper.GewuArchiveMapper;
import com.pluto.ndi.capabilities.util.CapabilityErrors;
import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class GewuArchiveService {
  private final GewuArchiveMapper mapper;
  private final DocumentDirectory documents;
  private final IdentityDirectory identities;
  private final AuditWriter audit;
  private static final DateTimeFormatter PREFIX =
      DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss_").withZone(ZoneId.of("Asia/Shanghai"));

  public GewuArchiveService(
      GewuArchiveMapper mapper,
      DocumentDirectory documents,
      IdentityDirectory identities,
      AuditWriter audit) {
    this.mapper = mapper;
    this.documents = documents;
    this.identities = identities;
    this.audit = audit;
  }

  private record Rights(boolean administrator, boolean group) {
    boolean all() {
      return administrator || group;
    }
  }

  private Rights rights(UUID actor) {
    identities.findProjectActor(actor).filter(a -> a.enabled()).orElseThrow(this::forbidden);
    var roles = identities.findProjectUser(actor).orElseThrow(this::forbidden).roleCodes();
    return new Rights(roles.contains("SYSTEM_ADMIN"), roles.contains("GROUP_REVIEWER"));
  }

  private void requireAction(UUID actor, String action) {
    if (!identities.hasPermission(actor, "capability.gewu_devices:" + action))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
  }

  private BusinessException forbidden() {
    return CapabilityErrors.forbidden();
  }

  private GewuArchive.Stored require(UUID actor, UUID id, boolean delete) {
    var rights = rights(actor);
    var row = mapper.find(id).orElseThrow(() -> CapabilityErrors.missing());
    if (!actor.equals(row.ownerId()) && !(delete ? rights.administrator() : rights.all()))
      throw forbidden();
    return row;
  }

  @Transactional(readOnly = true)
  public GewuArchive.Listing list(UUID actor, int page, int size) {
    requireAction(actor, "view");
    var r = rights(actor);
    if (page < 0 || page > 100000 || size < 1 || size > 100)
      throw CapabilityErrors.invalid("文件或分页参数无效：仅支持压缩包，单文件最多 100 MB");
    var rows =
        mapper.list(actor, r.all(), page, size).stream()
            .map(
                f ->
                    new GewuArchive.File(
                        f.id(),
                        f.originalName(),
                        f.byteSize(),
                        f.ownerName(),
                        f.uploadedAt(),
                        r.administrator() || actor.equals(f.ownerId())))
            .toList();
    return new GewuArchive.Listing(rows, mapper.count(actor, r.all()), page, size, r.all());
  }

  public UploadIntent begin(UUID actor, UploadCommand input) {
    requireAction(actor, "edit");
    rights(actor);
    if (input == null
        || !ArchiveUploadRules.acceptsName(input.originalName())
        || input.byteSize() < 1
        || input.byteSize() > ArchiveUploadRules.MAX_BYTES)
      throw CapabilityErrors.invalid("文件或分页参数无效：仅支持压缩包，单文件最多 100 MB");
    var intent =
        documents.beginUpload(
            ArchiveUploadRules.SCOPE,
            GewuArchive.PAGE_ID,
            actor,
            new UploadCommand(
                ArchiveUploadRules.SCOPE,
                input.originalName(),
                ArchiveUploadRules.MEDIA_TYPE,
                input.byteSize(),
                input.sha256Hex()));
    audit.record(
        actor,
        "GEWU_ARCHIVE",
        intent.documentId(),
        "UPLOAD_STARTED",
        Map.of("fileName", input.originalName()));
    return intent;
  }

  public DocumentSummary complete(UUID actor, UUID id) {
    requireAction(actor, "edit");
    var row = require(actor, id, false);
    if (!row.ownerId().equals(actor)) throw forbidden();
    var file = documents.completeUpload(ArchiveUploadRules.SCOPE, GewuArchive.PAGE_ID, actor, id);
    audit.record(actor, "GEWU_ARCHIVE", id, "UPLOADED", Map.of("fileName", file.originalName()));
    return file;
  }

  public GewuArchive.Download download(UUID actor, UUID id) {
    requireAction(actor, "view");
    var row = require(actor, id, false);
    if (row.uploadedAt() == null) throw CapabilityErrors.conflict();
    var name = PREFIX.format(row.uploadedAt()) + row.originalName();
    var intent = documents.downloadNamed(ArchiveUploadRules.SCOPE, GewuArchive.PAGE_ID, id, name);
    audit.record(actor, "GEWU_ARCHIVE", id, "DOWNLOADED", Map.of("fileName", row.originalName()));
    return new GewuArchive.Download(intent.attachmentUrl(), name, intent.expiresAt());
  }

  public void delete(UUID actor, UUID id) {
    requireAction(actor, "edit");
    var row = require(actor, id, true);
    documents.delete(ArchiveUploadRules.SCOPE, GewuArchive.PAGE_ID, id);
    audit.record(actor, "GEWU_ARCHIVE", id, "DELETED", Map.of("fileName", row.originalName()));
  }
}
