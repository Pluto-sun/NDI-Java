package com.pluto.ndi.capabilities.review.service;

import static com.pluto.ndi.capabilities.util.CapabilityErrors.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.capabilities.review.domain.AgentReviewFields;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@Transactional
public class AgentReviewImport extends TabularImportEngine<AgentReviewService.ImportValue> {
  private final AgentReviewService service;
  private final AgentReviewAccess access;
  private final boolean admin;

  public AgentReviewImport(
      AgentReviewService service,
      AgentReviewAccess access,
      NamedParameterJdbcTemplate jdbc,
      ImportWorkbookDirectory files,
      ObjectMapper json,
      Clock clock,
      AuditWriter audit,
      boolean admin) {
    super(
        new ImportTaskStore(jdbc, json, "agent_review"), files, json, clock, audit, "agent_review");
    this.service = service;
    this.access = access;
    this.admin = admin;
  }

  protected void authorize(UUID actor) {
    access.importAccess(actor);
    if (admin && !access.role(actor, "SYSTEM_ADMIN")) throw forbidden();
  }

  protected List<String> fields() {
    return admin ? AgentReviewFields.ALL : AgentReviewFields.APPLICATION;
  }

  protected List<Rule> rules() {
    return fields().stream()
        .map(
            k ->
                new Rule(
                    k,
                    AgentReviewFields.APPLICATION.contains(k) ? "REQUIRED" : k.equals("评审说明") ? "OPTIONAL" : "CONDITIONAL",
                    AgentReviewFields.REVIEW.contains(k) ? "评审说明选填；金额最多6位小数，超出截断；未通过时认定金额为空或0" : ""))
        .toList();
  }

  protected List<String> missing(Map<String, String> mapping) {
    return ImportWorkflow.missing(mapping, AgentReviewFields.APPLICATION);
  }

  protected AgentReviewService.ImportValue validate(UUID actor, Map<String, String> cells) {
    return service.validateImport(actor, cells, admin);
  }

  protected AgentReviewService.ImportValue duplicateCandidate(UUID actor, Map<String,String> cells) {
    var contract = Objects.toString(cells.get("合同编号"), "").strip();
    return contract.isBlank() ? null : new AgentReviewService.ImportValue(null, Map.of("合同编号",contract),Map.of(),false);
  }

  protected Object duplicateKey(AgentReviewService.ImportValue v) {
    return v.application().get("合同编号");
  }

  protected boolean duplicate(AgentReviewService.ImportValue v) {
    return service.duplicate(v.application().get("合同编号"), null);
  }

  protected UUID create(UUID actor, Map<String, String> cells) {
    return service.imported(actor, validate(actor, cells), current(actor).id());
  }

  protected BusinessException invalid(String text) {
    return com.pluto.ndi.capabilities.util.CapabilityErrors.invalid(text);
  }

  protected BusinessException conflict() {
    return com.pluto.ndi.capabilities.util.CapabilityErrors.conflict();
  }
}
