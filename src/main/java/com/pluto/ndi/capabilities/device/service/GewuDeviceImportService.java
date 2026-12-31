package com.pluto.ndi.capabilities.device.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.capabilities.device.domain.DeviceFields;
import com.pluto.ndi.capabilities.device.domain.DeviceProject;
import com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.Command;
import com.pluto.ndi.capabilities.device.mapper.GewuDeviceImportStore;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.web.*;
import java.time.Clock;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class GewuDeviceImportService extends TabularImportEngine<GewuDeviceLedgerService.Command> {
  private final GewuDeviceLedgerService ledger;

  public GewuDeviceImportService(
      GewuDeviceLedgerService ledger,
      GewuDeviceImportStore tasks,
      ImportWorkbookDirectory files,
      ObjectMapper json,
      Clock clock,
      AuditWriter audit) {
    super(tasks, files, json, clock, audit, "gewu_device");
    this.ledger = ledger;
  }

  protected void authorize(UUID actor) {
    ledger.authorizeImport(actor);
  }

  protected List<String> fields() {
    return GewuDeviceLedgerService.FIELDS;
  }

  protected List<ImportModels.Rule> rules() {
    return fields().stream()
        .map(
            f ->
                new ImportModels.Rule(
                    f,
                    required().contains(f) ? "REQUIRED" : "OPTIONAL",
                    f.equals("统计月份") ? "YYYY-MM；重复导入将新增明细，不包含附件" : ""))
        .toList();
  }

  private List<String> required() {
    return fields().stream()
        .filter(
            f ->
                f.equals("统计月份")
                    || GewuDeviceLedgerService.MATCH.contains(f)
                    || DeviceFields.REQUIRED.contains(f))
        .toList();
  }

  protected List<String> missing(Map<String, String> mapping) {
    return ImportWorkflow.missing(mapping, required());
  }

  protected GewuDeviceLedgerService.Command validate(UUID actor, Map<String, String> cells) {
    return ledger.validate(actor, cells);
  }

  protected java.util.function.Function<Map<String, String>, GewuDeviceLedgerService.Command>
      batchValidator(UUID actor) {
    return ledger.batchValidator(actor);
  }

  protected Object duplicateKey(GewuDeviceLedgerService.Command command) {
    return null;
  }

  @Override
  protected Set<Command> existingDuplicates(List<Command> values) {
    var names = DeviceProject.conflicts(values.stream().map(Command::project).toList());
    var conflicts = new HashSet<Command>();
    for (var command : values) if (names.contains(command.project().name())) conflicts.add(command);
    return conflicts;
  }

  @Override
  protected String existingDuplicateMessage() {
    return "项目名称：同批同名项目的省分、地市或客户名称冲突";
  }

  @Override
  protected UUID createValidated(UUID actor, Map<String, String> cells, Command command) {
    return ledger.createImported(actor, command);
  }

  protected UUID create(UUID actor, Map<String, String> cells) {
    return ledger.create(actor, cells);
  }

  protected BusinessException invalid(String message) {
    return com.pluto.ndi.capabilities.util.CapabilityErrors.invalid(message);
  }

  protected BusinessException conflict() {
    return new BusinessException(CommonErrorCode.CONFLICT);
  }
}
