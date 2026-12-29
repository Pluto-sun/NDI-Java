package com.pluto.ndi.documents.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** 允许申请签名的页面入口；绝对链接模式同时按入口选取签名主机。 */
@ConfigurationProperties(prefix = "ndi.storage.browser-access")
public record BrowserStorageProperties(List<String> origins) {
  public BrowserStorageProperties {
    origins = origins == null ? List.of() : List.copyOf(origins);
  }
}
