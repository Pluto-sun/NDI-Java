package com.pluto.ndi.documents.service;

import com.pluto.ndi.documents.util.ArchiveUploadPolicy;

/** 向业务模块公开压缩包上传约束，不暴露文档持久化及对象存储实现。 */
public final class ArchiveUploadRules {
  public static final String SCOPE = ArchiveUploadPolicy.SCOPE;
  public static final String MEDIA_TYPE = ArchiveUploadPolicy.MEDIA_TYPE;
  public static final long MAX_BYTES = ArchiveUploadPolicy.MAX_BYTES;

  private ArchiveUploadRules() {}

  public static boolean acceptsName(String name) {
    return ArchiveUploadPolicy.acceptsName(name);
  }
}
