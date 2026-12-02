package com.pluto.ndi.capabilities.review.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.capabilities.review.service.*;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import java.time.Clock;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

@Configuration
public class AgentReviewImportConfig {
  @Bean("agentReviewApplicantImport")
  public AgentReviewImport applicant(
      AgentReviewService s,
      AgentReviewAccess a,
      NamedParameterJdbcTemplate j,
      ImportWorkbookDirectory f,
      ObjectMapper o,
      Clock c,
      AuditWriter w) {
    return new AgentReviewImport(s, a, j, f, o, c, w, false);
  }

  @Bean("agentReviewAdminImport")
  public AgentReviewImport administrator(
      AgentReviewService s,
      AgentReviewAccess a,
      NamedParameterJdbcTemplate j,
      ImportWorkbookDirectory f,
      ObjectMapper o,
      Clock c,
      AuditWriter w) {
    return new AgentReviewImport(s, a, j, f, o, c, w, true);
  }
}
