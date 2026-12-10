package com.pluto.ndi.documents.util;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/** 待解密包只校验文件外层格式及完整性，不解压、不解析业务内容。 */
public final class ArchiveUploadPolicy {
  public static final String SCOPE = "GEWU_ARCHIVE";
  public static final String MEDIA_TYPE = "application/octet-stream";
  public static final long MAX_BYTES = 100L * 1024 * 1024;
  private static final Set<String> EXTENSIONS =
      Set.of(
          "zip", "7z", "rar", "tar", "gz", "tgz", "bz2", "tbz", "tbz2", "xz", "txz", "zst", "tzst",
          "cab", "lz4", "z");

  private ArchiveUploadPolicy() {}

  public static boolean acceptsName(String name) {
    if (name == null) return false;
    int dot = name.lastIndexOf('.');
    return dot > 0 && EXTENSIONS.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT));
  }

  public static boolean signature(byte[] head) {
    for (var magic :
        new int[][] {
          {0x50, 0x4b, 3, 4},
          {0x50, 0x4b, 5, 6},
          {0x50, 0x4b, 7, 8},
          {0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c},
          {0x52, 0x61, 0x72, 0x21, 0x1a, 7},
          {0x1f, 0x8b},
          {0x42, 0x5a, 0x68},
          {0xfd, 0x37, 0x7a, 0x58, 0x5a, 0},
          {0x28, 0xb5, 0x2f, 0xfd},
          {0x4d, 0x53, 0x43, 0x46},
          {4, 0x22, 0x4d, 0x18},
          {0x1f, 0x9d}
        }) {
      boolean match = head.length >= magic.length;
      for (int i = 0; match && i < magic.length; i++) match = (head[i] & 255) == magic[i];
      if (match) return true;
    }
    // 传统 TAR 可能没有 ustar 标志，按首个头部校验和识别。
    if (head.length < 512) return false;
    try {
      long expected =
          Long.parseLong(
              new String(head, 148, 8, StandardCharsets.US_ASCII).replace("\0", "").trim(), 8);
      long actual = 0;
      for (int i = 0; i < 512; i++) actual += i >= 148 && i < 156 ? 32 : head[i] & 255;
      return expected == actual;
    } catch (NumberFormatException ignored) {
      return false;
    }
  }
}
