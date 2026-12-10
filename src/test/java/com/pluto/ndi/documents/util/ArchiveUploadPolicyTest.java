package com.pluto.ndi.documents.util;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ArchiveUploadPolicyTest {
  @Test
  void acceptsCommonEncryptedArchiveContainersWithoutOpeningThem() {
    for (var name :
        new String[] {
          "文件.ZIP",
          "文件.7z",
          "文件.rar",
          "文件.tar.gz",
          "文件.tar.bz2",
          "文件.tar.xz",
          "文件.tgz",
          "文件.tar.zst",
          "文件.cab",
          "文件.lz4",
          "文件.Z"
        }) assertThat(ArchiveUploadPolicy.acceptsName(name)).as(name).isTrue();
    assertThat(ArchiveUploadPolicy.acceptsName("文件.xlsx")).isFalse();
    assertThat(ArchiveUploadPolicy.acceptsName("文件.zip.exe")).isFalse();
    for (var hex :
        new String[] {
          "504b0304",
          "504b0506",
          "377abcaf271c",
          "526172211a07",
          "1f8b",
          "425a68",
          "fd377a585a00",
          "28b52ffd",
          "4d534346",
          "04224d18",
          "1f9d"
        })
      assertThat(ArchiveUploadPolicy.signature(java.util.HexFormat.of().parseHex(hex)))
          .as(hex)
          .isTrue();
    assertThat(ArchiveUploadPolicy.signature("Excel 文本".getBytes())).isFalse();
  }
}
