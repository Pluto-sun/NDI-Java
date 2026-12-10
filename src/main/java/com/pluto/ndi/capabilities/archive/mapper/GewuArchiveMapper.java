package com.pluto.ndi.capabilities.archive.mapper;

import com.pluto.ndi.capabilities.archive.domain.GewuArchive;
import com.pluto.ndi.documents.service.ArchiveUploadRules;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class GewuArchiveMapper {
  private final JdbcTemplate jdbc;

  public GewuArchiveMapper(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  private static final String SOURCE =
      " FROM document_object d LEFT JOIN identity_user_account u ON u.id=d.uploaded_by WHERE"
          + " d.scope_type=? AND d.scope_id=UUID_TO_BIN(?) ";

  private List<Object> args() {
    return new ArrayList<>(List.of(ArchiveUploadRules.SCOPE, GewuArchive.PAGE_ID.toString()));
  }

  public long count(UUID actor, boolean all) {
    var args = args();
    if (!all) args.add(actor.toString());
    return jdbc.queryForObject(
        "SELECT COUNT(*)"
            + SOURCE
            + " AND d.status='AVAILABLE'"
            + (all ? "" : " AND d.uploaded_by=UUID_TO_BIN(?)"),
        Long.class,
        args.toArray());
  }

  public List<GewuArchive.Stored> list(UUID actor, boolean all, int page, int size) {
    var args = args();
    if (!all) args.add(actor.toString());
    args.add(size);
    args.add(page * size);
    return jdbc.query(
        "SELECT d.*,u.display_name"
            + SOURCE
            + " AND d.status='AVAILABLE'"
            + (all ? "" : " AND d.uploaded_by=UUID_TO_BIN(?)")
            + " ORDER BY d.completed_at DESC,d.id DESC LIMIT ? OFFSET ?",
        this::row,
        args.toArray());
  }

  public Optional<GewuArchive.Stored> find(UUID id) {
    var args = args();
    args.add(id.toString());
    return jdbc
        .query(
            "SELECT d.*,u.display_name"
                + SOURCE
                + " AND d.id=UUID_TO_BIN(?) AND d.status<>'DELETED'",
            this::row,
            args.toArray())
        .stream()
        .findFirst();
  }

  private GewuArchive.Stored row(ResultSet rs, int n) throws SQLException {
    return new GewuArchive.Stored(
        uuid(rs.getBytes("id")),
        uuid(rs.getBytes("uploaded_by")),
        rs.getString("display_name"),
        rs.getString("original_name"),
        rs.getLong("byte_size"),
        rs.getTimestamp("completed_at", Calendar.getInstance(TimeZone.getTimeZone("UTC"))) == null
            ? null
            : rs.getTimestamp("completed_at", Calendar.getInstance(TimeZone.getTimeZone("UTC")))
                .toInstant());
  }

  private UUID uuid(byte[] bytes) {
    var b = java.nio.ByteBuffer.wrap(bytes);
    return new UUID(b.getLong(), b.getLong());
  }
}
