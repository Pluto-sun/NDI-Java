package com.pluto.ndi.capabilities.device.domain;

import java.util.*;

/** 设备明细字段目录，文本不超过 500 字，TDL 与说明类文本不超过 2000 字。 */
public final class DeviceFields {
  private DeviceFields() {}

  public static final List<String> FIELDS =
      List.of(
          "接入设备名称",
          "当月新增接入设备数量",
          "设备厂商名称",
          "设备是否可直接连网",
          "设备连网方式",
          "接入协议（平台侧）",
          "接入协议（设备侧）",
          "协议插件",
          "日均数据采集量（条）",
          "使用物模型名称",
          "物模型 TDL",
          "所属工厂",
          "所属车间",
          "所属产线",
          "主要工艺");
  public static final Set<String> REQUIRED =
      Set.of(
          "接入设备名称",
          "当月新增接入设备数量",
          "设备是否可直接连网",
          "设备连网方式",
          "接入协议（平台侧）",
          "接入协议（设备侧）",
          "日均数据采集量（条）",
          "使用物模型名称");
  public static final Set<String> COUNTS = Set.of("当月新增接入设备数量", "日均数据采集量（条）");

  public record Input(String month, Map<String, String> fields) {}
}
