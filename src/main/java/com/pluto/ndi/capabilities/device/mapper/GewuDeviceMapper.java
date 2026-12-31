package com.pluto.ndi.capabilities.device.mapper;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class GewuDeviceMapper {
  private final JdbcTemplate jdbc;
  private final ObjectMapper json;

  public GewuDeviceMapper(JdbcTemplate jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  public record Device(
      UUID id,
      UUID deploymentId,
      String month,
      Map<String, String> fields,
      long version,
      UUID createdBy,
      UUID updatedBy,
      Instant createdAt,
      Instant updatedAt) {}

  private Device row(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
    try {
      return new Device(
          UUID.fromString(rs.getString("id")),
          UUID.fromString(rs.getString("parent")),
          rs.getString("metric_month"),
          json.readValue(rs.getString("fields"), new TypeReference<Map<String, String>>() {}),
          rs.getLong("version_no"),
          UUID.fromString(rs.getString("creator")),
          UUID.fromString(rs.getString("updater")),
          rs.getTimestamp("created_at").toInstant(),
          rs.getTimestamp("updated_at").toInstant());
    } catch (java.io.IOException e) {
      throw new IllegalStateException(e);
    }
  }

  private static final String SELECT =
      "SELECT BIN_TO_UUID(id) id,BIN_TO_UUID(deployment_id)"
          + " parent,metric_month,fields,version_no,BIN_TO_UUID(created_by)"
          + " creator,BIN_TO_UUID(updated_by) updater,created_at,updated_at FROM"
          + " capability_gewu_device";

  public Optional<Device> find(UUID parent, UUID id, boolean lock) {
    return jdbc
        .query(
            SELECT
                + " WHERE deployment_id=UUID_TO_BIN(?) AND id=UUID_TO_BIN(?) AND deleted_at IS NULL"
                + (lock ? " FOR UPDATE" : ""),
            this::row,
            parent.toString(),
            id.toString())
        .stream()
        .findFirst();
  }

  public Optional<UUID> parentId(UUID id) {
    return jdbc.query("""
        SELECT BIN_TO_UUID(deployment_id) FROM capability_gewu_device
        WHERE id = UUID_TO_BIN(?) AND deleted_at IS NULL
        """, (rs, row) -> UUID.fromString(rs.getString(1)), id.toString()).stream().findFirst();
  }

  public record Listing(
      List<Device> items,
      long totalElements,
      int totalPages,
      int page,
      int size,
      boolean canMaintain, boolean canDelete) {}

  public Listing list(UUID parent, String month, int page, int size, boolean maintain, boolean delete) {
    String where =
        " WHERE deployment_id=UUID_TO_BIN(?) AND deleted_at IS NULL" + (month == null ? "" : " AND metric_month=?");
    var args = new ArrayList<Object>();
    args.add(parent.toString());
    if (month != null) args.add(month);
    long count =
        jdbc.queryForObject(
            "SELECT COUNT(*) FROM capability_gewu_device" + where, Long.class, args.toArray());
    args.add(size);
    args.add(page * size);
    return new Listing(
        jdbc.query(
            SELECT + where + " ORDER BY metric_month DESC,id LIMIT ? OFFSET ?",
            this::row,
            args.toArray()),
        count,
        (int) ((count + size - 1) / size),
        page,
        size,
        maintain, delete);
  }

  public void save(
      UUID parent,
      UUID id,
      UUID actor,
      String month,
      Map<String, String> fields,
      Instant at,
      boolean create) {
    String body;
    try {
      body = json.writeValueAsString(fields);
    } catch (java.io.IOException e) {
      throw new IllegalStateException(e);
    }
    if (create)
      jdbc.update(
          "INSERT INTO"
              + " capability_gewu_device(id,deployment_id,metric_month,new_device_count,daily_data_count,fields,created_by,updated_by,created_at,updated_at)"
              + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,?,?,CAST(? AS"
              + " JSON),UUID_TO_BIN(?),UUID_TO_BIN(?),?,?)",
          id.toString(),
          parent.toString(),
          month,
          Integer.valueOf(fields.get("当月新增接入设备数量")),
          Integer.valueOf(fields.get("日均数据采集量（条）")),
          body,
          actor.toString(),
          actor.toString(),
          java.sql.Timestamp.from(at),
          java.sql.Timestamp.from(at));
    else
      jdbc.update(
          "UPDATE capability_gewu_device SET"
              + " metric_month=?,new_device_count=?,daily_data_count=?,fields=CAST(? AS"
              + " JSON),updated_by=UUID_TO_BIN(?),updated_at=?,version_no=version_no+1 WHERE"
              + " id=UUID_TO_BIN(?)",
          month,
          Integer.valueOf(fields.get("当月新增接入设备数量")),
          Integer.valueOf(fields.get("日均数据采集量（条）")),
          body,
          actor.toString(),
          java.sql.Timestamp.from(at),
          id.toString());
  }

  public void delete(UUID parent, UUID id, long version, UUID actor, Instant at) {
    var timestamp = java.sql.Timestamp.from(at);
    jdbc.update("""
        UPDATE capability_gewu_device
        SET deleted_at = ?, updated_at = ?, updated_by = UUID_TO_BIN(?), version_no = version_no + 1
        WHERE deployment_id = UUID_TO_BIN(?) AND id = UUID_TO_BIN(?) AND version_no = ? AND deleted_at IS NULL
        """, timestamp, timestamp, actor.toString(), parent.toString(), id.toString(), version);
  }

  // 调用方已持有主项行锁。当前读避免 REPEATABLE READ 快照漏掉并发提交的明细。
  public boolean retireIfEmpty(UUID parent, Instant now) {
    var remaining = jdbc.queryForObject("""
        SELECT COUNT(*) FROM capability_gewu_device
        WHERE deployment_id=UUID_TO_BIN(?) AND deleted_at IS NULL FOR UPDATE
        """, Long.class, parent.toString());
    if (remaining != 0) return false;
    var timestamp = java.sql.Timestamp.from(now);
    return jdbc.update("""
        UPDATE capability_gewu_deployment SET deleted_at=?, updated_at=?, version_no=version_no+1
        WHERE id=UUID_TO_BIN(?) AND deleted_at IS NULL
        """, timestamp, timestamp, parent.toString()) == 1;
  }
}
