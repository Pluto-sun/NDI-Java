package com.pluto.ndi.identity.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.shared.imports.ImportTaskStore;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class AccountImportMapper extends ImportTaskStore {
    private final NamedParameterJdbcTemplate jdbc;

    public AccountImportMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        super(jdbc, json, "account");
        this.jdbc = jdbc;
    }

    public Set<String> existingLogins(Set<String> logins) {
        if (logins.isEmpty()) return Set.of();
        return new HashSet<>(jdbc.queryForList(
                "SELECT login_name FROM identity_user_account WHERE login_name IN (:logins)",
                Map.of("logins", logins), String.class));
    }

    public Set<String> existingEmails(Set<String> emails) {
        if (emails.isEmpty()) return Set.of();
        return new HashSet<>(jdbc.queryForList(
                "SELECT LOWER(email) FROM identity_user_account WHERE email IN (:emails)",
                Map.of("emails", emails), String.class));
    }

    public void insert(UserAccountEntity user, List<String> roles) {
        var args = new MapSqlParameterSource()
                .addValue("id", user.id().toString())
                .addValue("login", user.loginName()).addValue("name", user.displayName())
                .addValue("email", user.email()).addValue("hash", user.passwordHash())
                .addValue("province", Objects.toString(user.provinceId(), null))
                .addValue("city", Objects.toString(user.cityId(), null));
        jdbc.update("""
                INSERT INTO identity_user_account
                    (id,login_name,display_name,email,password_hash,enabled,province_id,city_id)
                VALUES (UUID_TO_BIN(:id),:login,:name,:email,:hash,true,UUID_TO_BIN(:province),UUID_TO_BIN(:city))
                """, args);
        for (String role : roles)
            jdbc.update("INSERT INTO identity_user_role(user_id,role_code) VALUES(UUID_TO_BIN(:id),:role)",
                    args.addValue("role", role));
    }
}
