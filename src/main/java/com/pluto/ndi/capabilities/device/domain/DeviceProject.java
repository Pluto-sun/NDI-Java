package com.pluto.ndi.capabilities.device.domain;

import java.util.*;

public record DeviceProject(UUID province, UUID city, String name, String customer,
                            String reviewer, String industry) {
  public DeviceProject {
    name = name.trim();
    reviewer = Objects.toString(reviewer, "");
    industry = Objects.toString(industry, "");
  }

  public boolean matches(DeviceProject other) {
    return province.equals(other.province) && city.equals(other.city)
        && name.equals(other.name) && Objects.equals(customer, other.customer);
  }

  public DeviceProject fill(DeviceProject incoming) {
    return new DeviceProject(province, city, name, customer,
        reviewer.isBlank() ? incoming.reviewer : reviewer,
        industry.isBlank() ? incoming.industry : industry);
  }

  public static Set<String> conflicts(List<DeviceProject> rows) {
    var first = new HashMap<String, DeviceProject>();
    var conflicts = new HashSet<String>();
    for (var row : rows) {
      var previous = first.putIfAbsent(row.name, row);
      if (previous != null && !row.matches(previous)) conflicts.add(row.name);
    }
    return conflicts;
  }
}
