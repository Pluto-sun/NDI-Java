package com.pluto.ndi.capabilities.review.domain;

import java.util.*;

public final class AgentReviewFields {
  private AgentReviewFields() {}

  public static final List<String> APPLICATION =
      List.of("接口人", "省分", "合同编号", "智能体应用项目名称", "最终客户名称", "项目状态", "申请认定金额（万元）");
  public static final List<String> REVIEW = List.of("是否通过评阅", "智能体状态", "评审说明", "认定金额（万元）");
  public static final List<String> ALL =
      java.util.stream.Stream.concat(APPLICATION.stream(), REVIEW.stream()).toList();
  public static final Map<String, List<String>> OPTIONS =
      Map.of(
          "项目状态",
          List.of("未立项", "已立项"),
          "是否通过评阅",
          List.of("是", "否"),
          "智能体状态",
          List.of("待开发", "开发中", "已上线"));

  public record Input(UUID provinceId, Map<String, String> fields) {}

  public record Conclusion(String passed, String agentStatus, String explanation, String amount) {}
}
