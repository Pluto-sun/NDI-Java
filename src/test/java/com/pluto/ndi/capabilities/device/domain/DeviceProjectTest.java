package com.pluto.ndi.capabilities.device.domain;

import static org.assertj.core.api.Assertions.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class DeviceProjectTest {
  private final UUID province = UUID.randomUUID();
  private final UUID city = UUID.randomUUID();
  private final DeviceProject project = new DeviceProject(province, city, " 项目 ", "客户", "", "工业");

  @Test
  void groupsByTrimmedNameAndFillsOnlyMissingLabels() {
    var next = new DeviceProject(province, city, "项目", "客户", "甲", "制造");
    var last = new DeviceProject(province, city, "项目", "客户", "乙", "能源");
    assertThat(project.name()).isEqualTo("项目");
    assertThat(project.fill(next).fill(last))
        .isEqualTo(new DeviceProject(province, city, "项目", "客户", "甲", "工业"));
    assertThat(DeviceProject.conflicts(List.of(project, next, last))).isEmpty();
  }

  @Test
  void flagsEveryRowSharingAConflictingName() {
    var unrelated = new DeviceProject(province, city, "其他", "客户", "", "");
    for (var conflict : List.of(
        new DeviceProject(UUID.randomUUID(), city, "项目", "客户", "", ""),
        new DeviceProject(province, UUID.randomUUID(), "项目", "客户", "", ""),
        new DeviceProject(province, city, "项目", "其他", "", ""))) {
      assertThat(DeviceProject.conflicts(List.of(project, unrelated, conflict))).containsExactly("项目");
      assertThat(project.matches(conflict)).isFalse();
    }
  }
}
