package com.pluto.ndi.capabilities.device.mapper;

import com.pluto.ndi.capabilities.device.domain.DeviceProject;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class DeviceProjectMapper {
  private final JdbcTemplate jdbc;

  public DeviceProjectMapper(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public record Parent(UUID id, DeviceProject project) {}

  private static final String FIND = """
      SELECT BIN_TO_UUID(id), BIN_TO_UUID(province_id), BIN_TO_UUID(city_id),
             details->>'$."项目名称"', details->>'$."客户名称"',
             details->>'$."接口人"', details->>'$."所属行业"'
      FROM capability_gewu_deployment
      WHERE business_key=UNHEX(SHA2(?,256)) AND deleted_at IS NULL
      """;

  public Optional<Parent> find(String name, boolean lock) {
    return jdbc.query(lock ? FIND + " FOR UPDATE" : FIND, (rs, index) ->
        new Parent(UUID.fromString(rs.getString(1)), new DeviceProject(
            UUID.fromString(rs.getString(2)), UUID.fromString(rs.getString(3)),
            rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7))), name)
        .stream().findFirst();
  }

  // 用有效项目名唯一键串行化跨账号的并发建档。命中时不改原记录，随后用当前读复核。
  public Parent insertOrLock(UUID candidate, DeviceProject row) {
    jdbc.update("""
        INSERT INTO capability_gewu_deployment(id,province_id,city_id,details,updated_at)
        VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),
               JSON_OBJECT('项目名称',?,'客户名称',?,'接口人',?,'所属行业',?),NOW(6))
        ON DUPLICATE KEY UPDATE id=id
        """, candidate.toString(), row.province().toString(), row.city().toString(),
        row.name(), row.customer(), row.reviewer(), row.industry());
    return find(row.name(), true).orElseThrow();
  }

  public void updateLabels(UUID id, DeviceProject filled) {
    jdbc.update("""
        UPDATE capability_gewu_deployment
        SET details=JSON_SET(details,'$."接口人"',?,'$."所属行业"',?),
            updated_at=NOW(6), version_no=version_no+1
        WHERE id=UUID_TO_BIN(?) AND deleted_at IS NULL
        """, filled.reviewer(), filled.industry(), id.toString());
  }
}
