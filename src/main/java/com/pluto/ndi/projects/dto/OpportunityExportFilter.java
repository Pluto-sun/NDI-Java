package com.pluto.ndi.projects.dto;

import com.pluto.ndi.projects.domain.ProjectStage;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Incremental export envelope. Original flat ProjectExportRequest fields remain available. */
public record OpportunityExportFilter(String industryProduct, @Size(max = 5) List<ProjectStage> stage,
                                      String stageMode, Boolean coCreationBenchmark) {}
