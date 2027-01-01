package com.pluto.ndi.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.administration.domain.ImportTemplateCatalog;
import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.dto.AccountImportRequest.Confirm;
import com.pluto.ndi.identity.mapper.AccountImportMapper;
import com.pluto.ndi.identity.repository.*;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccountImportServiceTest {
    final UUID actor = UUID.randomUUID();
    final UUID id = UUID.randomUUID();
    final ObjectMapper json = new ObjectMapper();
    final AccountImportMapper tasks = mock(AccountImportMapper.class);
    final ImportSourceStore files = mock(ImportSourceStore.class);
    final UserAccountRepository users = mock(UserAccountRepository.class);
    final UserRoleRepository roles = mock(UserRoleRepository.class);
    final PasswordEncoder encoder = mock(PasswordEncoder.class);
    final AuditWriter audit = mock(AuditWriter.class);
    final Clock clock = Clock.systemUTC();
    final IdentityAdministrationService admin = new IdentityAdministrationService(users,roles,null,encoder,
            mock(OrganizationDirectory.class),null,audit,clock,null,null);
    final AccountImportService imports = new AccountImportService(admin, key -> new ImportTemplateConfig(
            key,key.title(),key.routeHint(),0,ImportTemplateCatalog.defaultFields(key)),
            tasks,encoder,files,json,clock,audit);

    @BeforeEach void setup() {
        var manager = UserAccountEntity.create("admin","管理员","hash");
        when(users.lockById(actor)).thenReturn(Optional.of(manager));
        when(users.findById(actor)).thenReturn(Optional.of(manager));
        when(roles.findRoleCodesByUserId(actor)).thenReturn(List.of("SYSTEM_ADMIN"));
    }

    Row row(int number, String phone, String role, String email) throws Exception {
        var cells = Map.of("loginName",phone,"roleCodes",role,"displayName"," 测试 ",
                "province","广东","city","广州市","email",email);
        return new Row(number,"READY","[]",null,json.writeValueAsString(cells),0,null);
    }

    void task(Row... rows) {
        var batch = new Batch(id,"PREVIEWED",rows.length,rows.length,0,0,0,null,List.of(rows));
        var task = new Task(UUID.randomUUID(),2,3,"test.xlsx",null,new Configuration("导入数据",1,Map.of()),
                null,batch,Instant.now(),List.of());
        when(tasks.find(actor)).thenReturn(Optional.of(new ImportTaskStore.Stored(task,"bucket","key",1,"sha")));
    }

    @Test void correctsWholeBatchAndFlagsBothSidesOfEachDuplicate() throws Exception {
        task(row(3,"13800000001","数科","A@B.com"),row(4," 13800000001 ","集团",""),
                row(5,"13800000002","接口人",""));
        var batch = imports.revise(actor,id,5,0,Map.of("email"," a@b.COM "));
        assertThat(batch.failedRows()).isEqualTo(3);
        assertThat(batch.rows().getFirst().errorsJson()).contains("登录名重复","邮箱重复");
        assertThat(batch.rows()).allSatisfy(r -> {
            assertThat(r.warnings()).hasSize(1);
            assertThat(r.sourceCellsJson()).doesNotContain("广东","广州市");
        });
    }

    @Test void confirmsOnlySelectedRowsUnderManagementLock() throws Exception {
        task(row(3,"13800000001","数科",""),row(4,"13800000002","SYSTEM_ADMIN",""));
        var password = UUID.randomUUID().toString();
        when(encoder.encode(password)).thenReturn("encoded");
        TransactionSynchronizationManager.initSynchronization();
        try {
            var result = imports.confirmAccounts(actor,id,new Confirm(List.of(3),password));
            assertThat(result.rows()).extracting(Row::status).containsExactly("IMPORTED","SKIPPED");
            assertThat(result.toString()).doesNotContain(password);
            var order = inOrder(users,roles,tasks);
            order.verify(users).lockAdministration();
            order.verify(users).lockById(actor);
            order.verify(roles).findRoleCodesByUserId(actor);
            order.verify(tasks).lock(actor);
            order.verify(tasks).existingLogins(Set.of("13800000001"));
            verify(tasks).insert(argThat(u -> u.enabled() && "encoded".equals(u.passwordHash())),eq(List.of("DS_TECH")));
            verify(audit,only()).record(eq(actor),eq("ACCOUNT_IMPORT"),eq(id),eq("ACCOUNT_IMPORT_COMPLETED"),
                    argThat(detail -> id.equals(detail.get("batchId")) && Integer.valueOf(1).equals(detail.get("importedRows"))
                            && !detail.toString().contains(password)));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test void multiRowAuditKeepsOnlyBatchCountsAndBoundedIdSamples() throws Exception {
        var rows = new java.util.ArrayList<Row>();
        for (int n = 3; n <= 14; n++) rows.add(row(n, "138000000%02d".formatted(n), "数科", ""));
        task(rows.toArray(Row[]::new));
        var password = UUID.randomUUID().toString();
        when(encoder.encode(password)).thenReturn("encoded");
        TransactionSynchronizationManager.initSynchronization();
        try {
            imports.confirmAccounts(actor, id, new Confirm(rows.stream().map(Row::rowNumber).toList(), password));
            verify(audit, only()).record(eq(actor), eq("ACCOUNT_IMPORT"), eq(id), eq("ACCOUNT_IMPORT_COMPLETED"),
                    argThat(detail -> id.equals(detail.get("batchId")) && Integer.valueOf(12).equals(detail.get("importedRows"))
                            && detail.get("records") instanceof List<?> records && records.size() == 10
                            && !detail.toString().contains("138000000") && !detail.toString().contains(password)));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test void refusesForgedReadyAdminAndPasswordlessOverloads() throws Exception {
        task(row(3,"13800000001","系统管理员",""));
        assertThatThrownBy(() -> imports.confirmAccounts(actor,id,new Confirm(List.of(3),"sample")))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> imports.confirm(actor,id,List.of(3))).isInstanceOf(BusinessException.class);
        verifyNoInteractions(encoder,audit);
        verify(tasks,never()).delete(any());
    }

    @ParameterizedTest
    @CsvSource({
            "【填写说明】请勿在此填写密码,13800000001,测试,test@example.org",
            "【填写说明】旧版说明,13800000001,密码安全专员,test@example.org",
            "【填写说明】旧版说明,13800000001,测试,password.ops@example.com",
            "【填写说明】旧版说明,12345,密码安全专员,test@example.org",
            "【填写说明】旧版说明,,测试,password.ops@example.com"
    })
    void acceptsTemplateNotesAndAccountValues(String note, String phone, String name, String email) throws Exception {
        when(files.storeFor(eq("account"), any(), any())).thenReturn(new ImportSourceStore.Stored("bucket", "key"));
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(
                new java.io.ByteArrayInputStream(imports.template(actor)));
                var output = new java.io.ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            sheet.getRow(1).getCell(0).setCellValue(note);
            var row = sheet.createRow(2);
            if (phone != null) row.createCell(0).setCellValue(phone);
            row.createCell(1).setCellValue(name);
            row.createCell(2).setCellValue("数科");
            row.createCell(5).setCellValue(email);
            var valid = sheet.createRow(3);
            valid.createCell(0).setCellValue("13900002105");
            valid.createCell(1).setCellValue("有效账号");
            valid.createCell(2).setCellValue("数科");
            book.write(output);
            var bytes = output.toByteArray();
            TransactionSynchronizationManager.initSynchronization();
            try {
                assertThat(imports.upload(actor, "accounts.xlsx", bytes, null, null).step()).isOne();
            } finally {
                TransactionSynchronizationManager.clearSynchronization();
            }
            var config = new Configuration(sheet.getSheetName(), 1,
                    Map.of("loginName","登录名","displayName","姓名","roleCodes","角色","email","邮箱"));
            assertThat(imports.read(bytes, config)).extracting(ExcelWorkbook.Line::number).containsExactly(3, 4);
        }
    }

    @ParameterizedTest
    @CsvSource({
            "0,0,6,密码",
            "0,0,6,初始密码",
            "0,0,6,password",
            "0,0,5,密码",
            "0,0,5,初 始 密 码",
            "0,0,1,ＰＡＳＳＷＯＲＤ",
            "0,0,5,pass-word",
            "0,2,5,密码（必填）",
            "0,3,1,【填写说明】初始密码",
            "0,2,1,Ｐａｓｓ＿Ｗｏｒｄ",
            "0,2,6,p-w-d",
            "1,110,0,初始密码",
            "2,1,0,【填写说明】初始密码"
    })
    void rejectsPasswordHeadersAcrossSheetsBeforeStorage(int sheetIndex, int rowIndex,
            int column, String label) throws Exception {
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(
                new java.io.ByteArrayInputStream(imports.template(actor)));
                var output = new java.io.ByteArrayOutputStream()) {
            book.cloneSheet(0);
            book.setSheetHidden(2, true);
            var sheet = book.getSheetAt(sheetIndex);
            var row = sheet.getRow(rowIndex);
            if (row == null) row = sheet.createRow(rowIndex);
            row.createCell(column).setCellValue(label);
            sheet.createRow(rowIndex + 1).createCell(column).setCellValue("secret-marker");
            book.write(output);
            assertThatThrownBy(() -> imports.upload(actor, "accounts.xlsx", output.toByteArray(), null, null))
                    .isInstanceOf(BusinessException.class).hasMessage("请删除密码列后重新上传");
            verifyNoInteractions(files, audit);
            verify(tasks, never()).save(any(), any());
        }
    }

    @Test void rejectsRepeatedHeaderReplacingNameEvenAfterNotes() throws Exception {
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(
                new java.io.ByteArrayInputStream(imports.template(actor)));
                var output = new java.io.ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            var repeated = sheet.createRow(3);
            for (var cell : sheet.getRow(0))
                repeated.createCell(cell.getColumnIndex()).setCellValue(cell.getStringCellValue());
            repeated.getCell(1).setCellValue("初始密码");
            sheet.createRow(4).createCell(1).setCellValue("secret-marker");
            book.write(output);
            assertThatThrownBy(() -> imports.upload(actor, "accounts.xlsx", output.toByteArray(), null, null))
                    .isInstanceOf(BusinessException.class).hasMessageContaining("密码列");
            verifyNoInteractions(files, audit);
            verify(tasks, never()).save(any(), any());
        }
    }

    @Test void rejectsPasswordColumnBeforeStorage() throws Exception {
        var bytes = ExcelWorkbook.template(List.of("登录名","初始密码"));
        assertThatThrownBy(() -> imports.upload(actor,"test.xlsx",bytes,null,null))
                .isInstanceOf(BusinessException.class).hasMessageContaining("密码列");
        verifyNoInteractions(files);
    }

    @Test void acceptsConfiguredPasswordReminderButRejectsExtraPasswordColumn() throws Exception {
        var fields = new ArrayList<>(ImportTemplateCatalog.defaultFields(ImportTemplateKey.ACCOUNTS));
        var email = fields.removeLast();
        fields.add(new ImportTemplateFieldConfig("email", email.label(), email.requirement(),
                true, true, "请勿在此填写密码", false));
        var service = new AccountImportService(admin, key -> new ImportTemplateConfig(key, key.title(),
                key.routeHint(), 1, fields), tasks, encoder, files, json, clock, audit);
        var bytes = service.template(actor);
        service.inspect("accounts.xlsx", bytes);
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(bytes));
                var output = new java.io.ByteArrayOutputStream()) {
            book.getSheetAt(0).getRow(1).createCell(6).setCellValue("初始密码");
            book.write(output);
            assertThatThrownBy(() -> service.inspect("accounts.xlsx", output.toByteArray()))
                    .isInstanceOf(BusinessException.class).hasMessageContaining("密码列");
        }
    }

    @Test void configuredEmailUsesDistinctColorAndCustomOrderWithSkippedNotes() throws Exception {
        var fields = new ArrayList<>(ImportTemplateCatalog.defaultFields(ImportTemplateKey.ACCOUNTS));
        var email = fields.removeLast();
        fields.addFirst(new ImportTemplateFieldConfig("email",email.label(),email.requirement(),
                true,true,"团队邮箱",true));
        var service = new AccountImportService(admin, key -> new ImportTemplateConfig(key,key.title(),
                key.routeHint(),1,fields),tasks,encoder,files,json,clock,audit);
        try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(
                new java.io.ByteArrayInputStream(service.template(actor)));
                var output = new java.io.ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            var header = sheet.getRow(0);
            assertThat(header.getLastCellNum()).isEqualTo((short)6);
            assertThat(header.getCell(0).getStringCellValue()).isEqualTo("邮箱");
            assertThat(sheet.getRow(1).getCell(0).getStringCellValue()).contains("团队邮箱");
            assertThat(header.getCell(0).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("FFF7E6");
            assertThat(header.getCell(1).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("FFF1F0");
            assertThat(header.getCell(4).getCellStyle().getFillForegroundXSSFColor().getARGBHex()).endsWith("F0F5FF");
            assertThat(book.getSheetAt(1).getRow(2).getCell(0).getStringCellValue()).contains("配置必填");
            sheet.createRow(2).createCell(0).setCellValue("test@example.org");
            book.write(output);
            assertThat(ExcelWorkbook.read(output.toByteArray(),sheet.getSheetName(),1,Map.of("email","邮箱"),
                    List.of("email"))).extracting(ExcelWorkbook.Line::number).containsExactly(3);
        }
    }
}
