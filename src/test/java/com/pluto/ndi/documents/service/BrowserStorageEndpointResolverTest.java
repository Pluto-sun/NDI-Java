package com.pluto.ndi.documents.service;

import static org.assertj.core.api.Assertions.*;

import com.pluto.ndi.documents.config.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.List;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.*;

class BrowserStorageEndpointResolverTest {
  private final StorageProperties storage =
      new StorageProperties(
          "http://127.0.0.1:9000",
          "http://public.example:8010",
          "a",
          "b",
          "ndi-documents",
          false,
          "us-east-1");

  @AfterEach
  void clear() {
    RequestContextHolder.resetRequestAttributes();
  }

  private void request(String host, String scheme, String remote, String forwarded) {
    var r = new MockHttpServletRequest();
    r.addHeader("Host", host);
    r.setScheme(scheme);
    r.setRemoteAddr(remote);
    if (forwarded != null) r.addHeader("X-Forwarded-Proto", forwarded);
    r.addHeader("X-Forwarded-Host", "evil.example:9000");
    RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(r));
  }

  @Test
  void selectsOnlyRegisteredEntryAndKeepsActualNatPort() {
    var resolver =
        new BrowserStorageEndpointResolver(
            storage,
            new BrowserStorageProperties(
                List.of("http://public.example:8010", "http://100.127.25.120:8088")));
    request("public.example:8010", "http", "127.0.0.1", "http");
    assertThat(resolver.endpoint()).isEqualTo("http://public.example:8010");
    request("100.127.25.120:8088", "http", "127.0.0.1", null);
    assertThat(resolver.endpoint()).isEqualTo("http://100.127.25.120:8088");
    request("evil.example:9000", "http", "127.0.0.1", null);
    assertThatThrownBy(resolver::endpoint).isInstanceOf(BusinessException.class);
    request("public.example:8010@evil.example", "http", "127.0.0.1", null);
    assertThatThrownBy(resolver::endpoint).isInstanceOf(BusinessException.class);
    RequestContextHolder.resetRequestAttributes();
    assertThat(resolver.endpoint()).isEqualTo(storage.publicEndpoint());
  }

  @Test
  void sameOriginSigningStillRejectsUnregisteredHosts() {
    var resolver = new BrowserStorageEndpointResolver(
        storage, new BrowserStorageProperties(List.of("https://app.example")));
    var signer = new MinioObjectStorage(storage, resolver);
    request("app.example", "https", "127.0.0.1", null);
    assertThat(signer.signUpload("ndi-documents", "staging/key")).startsWith("/ndi-documents/");
    request("evil.example", "https", "127.0.0.1", null);
    assertThatThrownBy(() -> signer.signAttachment("ndi-documents", "objects/key", "资料.pdf"))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void supportsTrustedTlsProxyButNeverTrustsRemoteForwardedProtocol() {
    var resolver =
        new BrowserStorageEndpointResolver(
            storage, new BrowserStorageProperties(List.of("https://app.example")));
    request("app.example", "http", "127.0.0.1", "https");
    assertThat(resolver.endpoint()).isEqualTo("https://app.example");
    request("app.example", "http", "192.0.2.50", "https");
    assertThatThrownBy(resolver::endpoint).isInstanceOf(BusinessException.class);
  }

  @Test
  void rejectsUnsafeConfigurationAndPreservesLegacyBehavior() {
    for (var entry :
        List.of(
            "http://x/a",
            "http://a@x",
            "http://x?token=a",
            "http://x#x",
            "file:///tmp/a",
            "http://x:65536"))
      assertThatThrownBy(
              () ->
                  new BrowserStorageEndpointResolver(
                      storage, new BrowserStorageProperties(List.of(entry))))
          .isInstanceOf(IllegalArgumentException.class);
    var legacy =
        new BrowserStorageEndpointResolver(storage, new BrowserStorageProperties(List.of()));
    request("unregistered.example", "http", "127.0.0.1", null);
    assertThat(legacy.endpoint()).isEqualTo(storage.publicEndpoint());
    assertThatThrownBy(
            () ->
                new BrowserStorageEndpointResolver(
                    new StorageProperties(
                        "http://x", "http://y", "a", "b", "ndi-documents", false, null, false),
                    new BrowserStorageProperties(List.of("http://x"))))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
