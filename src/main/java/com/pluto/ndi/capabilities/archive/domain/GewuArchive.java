package com.pluto.ndi.capabilities.archive.domain;

import java.time.Instant;
import java.util.UUID;

/** 页面级待解密包，与项目明细及 Excel 导入任务无关。 */
public final class GewuArchive {
  public static final UUID PAGE_ID = UUID.fromString("8a244511-ea79-43d1-8f95-9c2ad78cdf01");

  private GewuArchive() {}

  public record Stored(
      UUID id,
      UUID ownerId,
      String ownerName,
      String originalName,
      long byteSize,
      Instant uploadedAt) {}

  public record File(
      UUID id,
      String originalName,
      long byteSize,
      String ownerName,
      Instant uploadedAt,
      boolean canDelete) {}

  public record Listing(
      java.util.List<File> items, long total, int page, int size, boolean canReadAll) {}

  public record Download(String attachmentUrl, String fileName, Instant expiresAt) {}
}
