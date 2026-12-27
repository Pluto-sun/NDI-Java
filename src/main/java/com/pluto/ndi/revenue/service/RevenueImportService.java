package com.pluto.ndi.revenue.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.revenue.domain.*;
import com.pluto.ndi.revenue.mapper.RevenueImportMapper;
import com.pluto.ndi.revenue.util.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.*;

/** 计收只提供来源字段、唯一键和授权；任务编排复用公共导入引擎。 */
@Service
@Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
public class RevenueImportService extends TabularImportEngine<RevenueFields.Source> {
    private final RevenueAccessService access;
    private final RevenueService entries;

    public RevenueImportService(
            RevenueAccessService access,
            RevenueService entries,
            RevenueImportMapper tasks,
            ImportWorkbookDirectory files,
            ObjectMapper json,
            Clock clock,
            AuditWriter audit) {
        super(tasks, files, json, clock, audit, "revenue");
        this.access = access;
        this.entries = entries;
    }

    @Override
    protected boolean preserveRawNumbers() { return true; }

    protected void authorize(UUID actor) {
        access.importAccess(actor);
    }

    protected List<String> fields() {
        return RevenueImport.fields();
    }

    protected List<Rule> rules() {
        return RevenueImport.rules();
    }

    protected List<String> missing(Map<String, String> mapping) {
        return ImportWorkflow.missing(mapping, RevenueImport.REQUIRED);
    }

    protected RevenueFields.Source validate(UUID actor, Map<String, String> values) {
        return entries.validateImport(actor, values).source();
    }

    protected RevenueFields.Source duplicateCandidate(UUID actor, Map<String,String> values) {
        try { return entries.duplicateCandidate(values); }
        catch (BusinessException | IllegalArgumentException ignored) { return null; }
    }

    protected Object duplicateKey(RevenueFields.Source s) {
        return Revenue.NETWORK.equals(s.fields().get(Revenue.CATEGORY_FIELD)) ? null : s.businessKey();
    }

    @Override
    protected String fileDuplicateMessage() {
        return "与文件内前序记录重复：" + RevenueError.DUPLICATE_BUSINESS_KEY;
    }

    @Override
    protected String existingDuplicateMessage() {
        return "系统内已存在相同记录：" + RevenueError.DUPLICATE_BUSINESS_KEY;
    }

    @Override
    protected String confirmationFailureMessage(boolean existingDuplicate) {
        return existingDuplicate ? existingDuplicateMessage() + "，请重新预检" : super.confirmationFailureMessage(false);
    }

    @Override
    protected Set<RevenueFields.Source> existingDuplicates(List<RevenueFields.Source> sources) {
        return entries.existingDuplicates(sources);
    }

    @Override
    protected UUID createValidated(UUID actor, Map<String, String> values, RevenueFields.Source source, UUID approver) {
        return entries.importEntry(actor, values, approver).id();
    }

    protected UUID create(UUID actor, Map<String, String> values) {
        return entries.importEntry(actor, values).id();
    }

    @Override
    protected com.pluto.ndi.shared.excel.ExcelWorkbook.Inspection inspect(String fileName, byte[] data)
            throws java.io.IOException {
        return RevenueExcel.inspect(fileName, data, fields());
    }

    protected List<com.pluto.ndi.shared.excel.ExcelWorkbook.Line> read(
            byte[] bytes, Configuration config) throws java.io.IOException {
        return RevenueExcel.read(
                bytes, config.sheetName(), config.headerRowNo(), config.fieldMapping(), fields());
    }

    protected BusinessException invalid(String text) {
        return RevenueFields.invalid(text);
    }

    protected BusinessException conflict() {
        return new BusinessException(RevenueError.conflict());
    }
}
