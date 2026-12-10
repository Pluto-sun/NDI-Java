package com.pluto.ndi.documents.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** 允许使用同源文件代理的页面入口；空配置保留原有固定入口行为。 */
@ConfigurationProperties(prefix = "ndi.storage.browser-access")
public record BrowserStorageProperties(List<String> origins) {
  public BrowserStorageProperties {
    origins = origins == null ? List.of() : List.copyOf(origins);
  }
}
