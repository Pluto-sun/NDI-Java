package com.pluto.ndi.capabilities.util;

import com.pluto.ndi.shared.web.*;
import org.springframework.http.HttpStatus;

public final class CapabilityErrors {
  private CapabilityErrors() {}

  public static BusinessException invalid(String text) {
    return failure(HttpStatus.BAD_REQUEST, text);
  }

  public static BusinessException missing() {
    return failure(HttpStatus.NOT_FOUND, "记录不存在或已不可用");
  }

  public static BusinessException forbidden() {
    return failure(HttpStatus.FORBIDDEN, "无权执行此操作");
  }

  public static BusinessException conflict() {
    return failure(HttpStatus.CONFLICT, "记录已变更，请刷新后重试");
  }

  public static BusinessException failure(HttpStatus status, String text) {
    return new BusinessException(
        new ErrorCode() {
          public HttpStatus status() {
            return status;
          }

          public String code() {
            return "CAPABILITY_" + status.value();
          }

          public String title() {
            return "能力指标操作失败";
          }

          public String message() {
            return text;
          }
        });
  }
}
