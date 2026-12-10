package com.pluto.ndi.documents.service;

import com.pluto.ndi.documents.config.BrowserStorageProperties;
import com.pluto.ndi.documents.config.StorageProperties;
import com.pluto.ndi.documents.domain.DocumentErrorCode;
import com.pluto.ndi.shared.web.BusinessException;
import java.net.URI;
import java.util.*;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** 仅在预先登记的入口中选择签名主机；不信任客户端提交的目标地址。 */
@Component
public class BrowserStorageEndpointResolver {
  private final String fallback;
  private final Set<String> origins;

  public BrowserStorageEndpointResolver(
      StorageProperties storage, BrowserStorageProperties browser) {
    fallback = storage.publicEndpoint();
    var approved = new LinkedHashSet<String>();
    for (String value : browser.origins()) {
      if (!value.isBlank()) approved.add(origin(value));
    }
    if (approved.size() > 16) throw new IllegalArgumentException("文件浏览器入口最多配置16个");
    if (!approved.isEmpty()
        && (storage.signingRegion() == null || storage.signingRegion().isBlank()))
      throw new IllegalArgumentException("启用文件双入口时必须明确配置 MinIO 签名 Region");
    origins = Collections.unmodifiableSet(approved);
  }

  public Set<String> approvedOrigins() {
    return origins;
  }

  public String endpoint() {
    var context = RequestContextHolder.getRequestAttributes();
    // 后台任务不依赖某个用户的浏览器入口，继续使用固定的默认地址。
    if (origins.isEmpty() || !(context instanceof ServletRequestAttributes attributes))
      return fallback;
    var request = attributes.getRequest();
    String scheme = request.getScheme();
    // 只接受本机反向代理提供的协议，Host 则保留实际公网端口，不使用监听端口覆盖它。
    if (Set.of("127.0.0.1", "::1", "0:0:0:0:0:0:0:1").contains(request.getRemoteAddr())) {
      String forwarded = request.getHeader("X-Forwarded-Proto");
      if (forwarded != null && Set.of("http", "https").contains(forwarded)) scheme = forwarded;
    }
    String host = request.getHeader("Host");
    if (host == null) throw new BusinessException(DocumentErrorCode.UNTRUSTED_ENTRY);
    try {
      String candidate = origin(scheme + "://" + host);
      if (origins.contains(candidate)) return candidate;
    } catch (IllegalArgumentException ignored) {
    }
    throw new BusinessException(DocumentErrorCode.UNTRUSTED_ENTRY);
  }

  static String origin(String text) {
    try {
      var uri = URI.create(text);
      String scheme = Objects.toString(uri.getScheme(), "").toLowerCase(Locale.ROOT);
      if (!Set.of("http", "https").contains(scheme)
          || uri.getHost() == null
          || uri.getRawUserInfo() != null
          || uri.getRawQuery() != null
          || uri.getRawFragment() != null
          || uri.getRawPath() != null && !uri.getRawPath().isEmpty()
          || uri.getPort() == 0
          || uri.getPort() > 65535) throw new IllegalArgumentException();
      int port = uri.getPort();
      if (scheme.equals("http") && port == 80 || scheme.equals("https") && port == 443) port = -1;
      return new URI(scheme, null, uri.getHost().toLowerCase(Locale.ROOT), port, null, null, null)
          .toString();
    } catch (Exception failure) {
      throw new IllegalArgumentException("文件浏览器入口须为不带路径、凭据和查询参数的 HTTP/HTTPS Origin");
    }
  }
}
