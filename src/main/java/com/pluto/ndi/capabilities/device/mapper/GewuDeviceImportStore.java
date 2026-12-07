package com.pluto.ndi.capabilities.device.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.imports.ImportTaskStore;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class GewuDeviceImportStore extends ImportTaskStore {
  public GewuDeviceImportStore(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
    super(jdbc, json, "gewu_device");
  }
}
