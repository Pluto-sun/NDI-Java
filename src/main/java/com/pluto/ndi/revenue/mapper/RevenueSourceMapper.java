package com.pluto.ndi.revenue.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.revenue.domain.Revenue;
import com.pluto.ndi.revenue.util.RevenueFields.Source;
import com.pluto.ndi.revenue.util.RevenueOrganizationNames;
import java.sql.Types;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

/** 只修改来源列，生效认定和集成归属保持独立。 */
@Repository
public class RevenueSourceMapper {
  private final NamedParameterJdbcTemplate jdbc;
  private final ObjectMapper json;
  public RevenueSourceMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) { this.jdbc=jdbc; this.json=json; }
  private String encode(Object value) { try { return json.writeValueAsString(value); } catch (java.io.IOException e) { throw new IllegalStateException(e); } }

  public Optional<UUID> assignedProvince(Source source) {
    if (!source.organization()) return Optional.ofNullable(source.provinceId());
    if (!"具体组织".equals(source.fields().get("省份名称"))) return Optional.empty();
    return jdbc.query("SELECT BIN_TO_UUID(province_id) FROM revenue_organization_province WHERE organization_key=:key AND province_id IS NOT NULL",
        new MapSqlParameterSource().addValue("key",RevenueOrganizationNames.key(source.fields().get("地市/组织名称")),Types.BINARY),
        (r,n)->UUID.fromString(r.getString(1))).stream().findFirst();
  }
  public boolean duplicate(UUID except, Source source) {
    if (Revenue.NETWORK.equals(source.fields().get(Revenue.CATEGORY_FIELD))) return false;
    var key=source.businessKey();
    return jdbc.queryForObject("""
      SELECT COUNT(*) FROM revenue_entry WHERE business_unique_active_key=1 AND id<>UUID_TO_BIN(:id)
       AND fee_month_key=:fee AND contract_number_key=:contract AND clause_number_key=:clause
       AND business_number_hash=UNHEX(SHA2(:business,256))
       AND natural_customer_name_hash=UNHEX(SHA2(:customer,256)) AND product_code_hash=UNHEX(SHA2(:product,256))
       AND product_name_hash=UNHEX(SHA2(CONVERT(:productName USING utf8mb4),256))
      """,Map.of("id",except.toString(),"fee",key.get(0),"contract",key.get(1),"clause",key.get(2),"business",key.get(3),"customer",key.get(4),"product",key.get(5),
          "productName",key.get(6)),Long.class)>0;
  }
  public void markRequest(UUID request, Map<String,String> before, Source source) {
    jdbc.update("UPDATE revenue_recognition_request SET request_type='SOURCE_CHANGE',before_source=CAST(:before AS JSON),proposed_source=CAST(:after AS JSON) WHERE id=UUID_TO_BIN(:id)",
        Map.of("id",request.toString(),"before",encode(before),"after",encode(source.fields())));
  }
  public void update(UUID id, Source source, Instant at) {
    UUID cityId = source.organization() || source.provinceId() == null ? null : source.cityId();
    var args=new MapSqlParameterSource("id",id.toString()).addValue("month",source.month()==null?null:source.month()+"-01")
        .addValue("province",source.provinceId()==null?null:source.provinceId().toString())
        .addValue("city",cityId==null?null:cityId.toString()).addValue("organization",source.organization())
        .addValue("candidate",source.reference().candidate()).addValue("fallback",source.reference().fallback())
        .addValue("contract",source.contractNo()).addValue("clause",source.clauseNo()).addValue("clauseAmount",source.clauseAmount())
        .addValue("sourceAmount",source.sourceAmount()).addValue("source",encode(source.fields())).addValue("at",java.sql.Timestamp.from(at))
        .addValue("key",source.organization() && "具体组织".equals(source.fields().get("省份名称"))?RevenueOrganizationNames.key(source.fields().get("地市/组织名称")):null,Types.BINARY);
    jdbc.update("""
        UPDATE revenue_entry SET account_month=:month,province_id=UUID_TO_BIN(:province),city_id=UUID_TO_BIN(:city),specific_organization=:organization,
         sync_candidate=:candidate,sync_fallback=:fallback,contract_no=:contract,clause_no=:clause,clause_amount=:clauseAmount,source_amount=:sourceAmount,
         source_fields=CAST(:source AS JSON),source_organization_key=:key,updated_at=:at WHERE id=UUID_TO_BIN(:id)
        """,args);
  }

  public void fillNumbers(UUID id,String contract,String business) {
    var ref=com.pluto.ndi.formal.dto.RevenueReference.of(contract,business);
    jdbc.update("""
        UPDATE revenue_entry SET source_fields=JSON_SET(source_fields,'$."业务号码/项目编号"',:business,'$."合同编号"',:contract),
          contract_no=:contract,sync_candidate=:candidate,sync_fallback=:fallback,
          version_no=version_no+1,updated_at=UTC_TIMESTAMP(6)
        WHERE id=UUID_TO_BIN(:id) AND active_key=1 AND sync_candidate IS NULL
        """,Map.of("id",id.toString(),"business",business,"contract",contract,
                    "candidate",ref.candidate(),"fallback",ref.fallback()));
  }

  public void fillProvince(UUID id, UUID province) {
    jdbc.update("""
        UPDATE revenue_entry SET recognition=JSON_SET(JSON_REMOVE(recognition,'$.integratedOrganization'),
            '$.integratedProvinceId',:province),version_no=version_no+1,updated_at=UTC_TIMESTAMP(6)
        WHERE id=UUID_TO_BIN(:id) AND active_key=1 AND recognition IS NOT NULL
        """,Map.of("id",id.toString(),"province",province.toString()));
  }
}
