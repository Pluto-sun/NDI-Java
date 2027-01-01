package com.pluto.ndi.shared.audit;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import static java.util.Map.entry;

/** 只翻译已登记的完整码。读模型和筛选共用同一词表。 */
public final class AuditLabels {
    private AuditLabels() {}

    private static final Map<String, String> RESOURCES = Map.ofEntries(
            entry("PROJECTS", "商机"), entry("AGENT_REVIEWS", "智能体评审"),
            entry("account", "账号"), entry("production", "排产"), entry("revenue", "计收"),
            entry("snapshot", "历史快照"), entry("gewu_device", "格物设备"), entry("wangwu", "万悟"),
            entry("agents_live", "已上线智能体"), entry("agents_development", "开发中智能体"), entry("agent_review", "智能体评审"),
            entry("PROJECT", "商机"), entry("PROJECT_DRAFT", "商机草稿"), entry("PROJECT_IMPORT", "商机导入"),
            entry("PROJECT_EXPORT", "商机导出"), entry("PROJECT_APPROVAL", "商机审批"),
            entry("PROJECT_NOTIFICATION", "商机通知"), entry("DIGITAL_MAPPING", "数字化映射"),
            entry("FORMAL_PROJECT", "正式项目"), entry("FORMAL_APPROVAL", "正式项目审批"),
            entry("FORMAL_PROJECT_MERGE", "正式项目合并"), entry("FORMAL_REVENUE_BACKFILL", "正式项目计收回填"),
            entry("PRODUCTION_PLAN", "排产计划"), entry("REVENUE_ENTRY", "计收明细"),
            entry("REVENUE_REQUEST", "计收申请"), entry("REVENUE_NOTIFICATION", "计收通知"),
            entry("REVENUE_ORGANIZATION", "计收组织"), entry("GEWU_DEVICE", "格物设备"),
            entry("GEWU_DEPLOYMENT", "格物部署"), entry("GEWU_ARCHIVE", "格物压缩包"),
            entry("WANGWU", "万悟"), entry("AGENTS_LIVE", "已上线智能体"), entry("AGENTS_DEVELOPMENT", "开发中智能体"),
            entry("AGENT_REVIEW", "智能体评审"), entry("AGENT_NOTIFICATION", "智能体通知"),
            entry("MONTHLY_USAGE", "月度用量"), entry("SYSTEM_FEEDBACK", "意见收集箱"),
            entry("OPERATION_LOG", "操作日志"), entry("IDENTITY_ACCOUNT", "用户账号"),
            entry("ROLE_PERMISSION_CONFIG", "角色权限配置"), entry("APPROVAL_POLICY_CONFIG", "审批策略配置"),
            entry("IMPORT_TEMPLATE_CONFIGURATION", "导入模板配置"), entry("LIST_COLUMN_CONFIGURATION", "列表列配置"),
            entry("REMINDER_CONFIGURATION", "提醒配置"), entry("BACKUP", "系统备份"), entry("RESTORE", "系统恢复"),
            entry("ACCOUNT", "账号"), entry("PRODUCTION", "排产"), entry("REVENUE", "计收"), entry("SNAPSHOT", "历史快照"),
            entry("ACCOUNT_IMPORT", "账号导入"), entry("PRODUCTION_IMPORT", "排产导入"), entry("REVENUE_IMPORT", "计收导入"),
            entry("SNAPSHOT_IMPORT", "历史快照导入"), entry("GEWU_DEVICE_IMPORT", "格物设备导入"),
            entry("WANGWU_IMPORT", "万悟导入"), entry("AGENTS_LIVE_IMPORT", "已上线智能体导入"),
            entry("AGENTS_DEVELOPMENT_IMPORT", "开发中智能体导入"), entry("AGENT_REVIEW_IMPORT", "智能体评审导入"));

    private static final Map<String, String> EVENTS = Map.ofEntries(
            entry("TOGGLE", "切换启用状态"), entry("BACKUP_RESTORED", "恢复备份"),
            entry("BATCH_DELETED", "批量删除"), entry("MONTHLY_IMPORT_COMPLETED", "月度用量导入完成"),
            entry("INACTIVITY_MANUAL_TRIGGER", "手动触发督办"), entry("INACTIVITY_RESOLVED", "督办闭环"),
            entry("INACTIVITY_FORWARD", "转发督办"), entry("INACTIVITY_REMINDER_PROVINCE", "省分督办提醒"),
            entry("INACTIVITY_REMINDER_INTERFACE", "接口人督办提醒"), entry("INACTIVITY_REMINDER_GROUP", "集团督办提醒"),
            entry("BACKFILL_MANUAL", "手动回填"), entry("BACKFILL_STARTUP", "启动回填"),
            entry("HISTORICAL_IMPORTED", "导入历史记录"), entry("FIX_BUSINESS_NO", "补正业务编号"),
            entry("FIX_MISSING_PROVINCE", "补正缺失省分"),
            entry("CREATE", "创建"), entry("CREATED", "创建"), entry("EDIT", "编辑"), entry("UPDATE", "更新"),
            entry("UPDATED", "更新"), entry("DELETE", "删除"), entry("DELETED", "删除"), entry("SAVED", "保存"),
            entry("RESET", "重置"), entry("SUBMIT", "提交"), entry("SUBMITTED", "提交"), entry("APPROVE", "审批通过"),
            entry("APPROVED", "审批通过"), entry("REJECT", "驳回"), entry("REJECTED", "驳回"), entry("WITHDRAWN", "撤回"),
            entry("RETURNED", "退回"), entry("REVIEWED", "完成评审"), entry("APPROVAL_FAILED", "审批失败"),
            entry("BENCHMARK", "标杆设置"), entry("APPLY", "应用合并"), entry("ROLLBACK", "撤销合并"),
            entry("DRAFT_CREATED", "创建草稿"), entry("DRAFT_UPDATED", "更新草稿"), entry("DRAFT_DELETED", "删除草稿"),
            entry("APPLICATION_CREATED", "创建申请"), entry("APPLICATION_UPDATED", "更新申请"),
            entry("MARK_READ", "标记已读"), entry("EXPORTED", "导出"), entry("CSV_EXPORTED", "导出 CSV"),
            entry("PROJECT_CREATED", "创建商机"), entry("PROJECT_PROFILE_UPDATED", "更新商机资料"),
            entry("PROJECT_PEOPLE_UPDATED", "更新商机人员"), entry("PROJECT_DELETED", "删除商机"),
            entry("PROJECT_CONVERTED", "商机转正式项目"), entry("CONVERSION_SUBMITTED", "提交转正式项目申请"),
            entry("CONVERSION_MERGE", "商机转入并合并"), entry("STAGE_ADVANCED", "推进阶段"),
            entry("STAGE_SUBMITTED", "提交阶段推进申请"), entry("PROGRESS_APPENDED", "新增进展"),
            entry("MAJOR_CHANGE_APPLIED", "重大变更生效"), entry("MAJOR_CHANGE_SUBMITTED", "提交重大变更"),
            entry("PROJECT_APPROVAL_REASSIGNED", "重新分配商机审批"), entry("PROJECT_EXPORTED", "导出商机"),
            entry("PROJECT_EXPORT_FAILED", "商机导出失败"), entry("FORMAL_FILTERED_DELETED", "按条件删除正式项目"),
            entry("RESOLVE_ATTRIBUTION", "处理归属"), entry("RECALCULATE_NEGATIVE_NET", "重算负净额"),
            entry("REVENUE_SYNC_SOFT_DELETE", "计收同步软删"), entry("REVENUE_SYNC_CREATE", "计收同步创建"),
            entry("REVENUE_SYNC_UPDATE", "计收同步更新"), entry("REVENUE_CREATED", "新增计收"),
            entry("REVENUE_ENTRY_DELETED", "删除计收明细"), entry("REVENUE_FILTERED_DELETED", "按条件删除计收"),
            entry("REVENUE_SOURCE_UPDATED", "更新计收来源"), entry("REVENUE_SOURCE_SUBMITTED", "提交计收来源变更"),
            entry("REVENUE_SUBMITTED", "提交计收申请"), entry("REVENUE_RECOGNIZED", "计收认定"),
            entry("REVENUE_APPROVED", "计收审批通过"), entry("REVENUE_REJECTED", "计收审批驳回"),
            entry("REVENUE_WITHDRAWN", "撤回计收申请"), entry("REVENUE_ORGANIZATION_PROVINCE_CHANGED", "变更计收组织省分"),
            entry("PRODUCTION_PLAN_CREATED", "创建排产计划"), entry("PRODUCTION_PLAN_UPDATED", "更新排产计划"),
            entry("PRODUCTION_PLAN_DELETED", "删除排产计划"), entry("GEWU_DEPLOYMENT_CREATED", "创建格物部署"),
            entry("GEWU_DEPLOYMENT_UPDATED", "更新格物部署"), entry("INTELLIGENCE_CAPABILITY_DELETED", "删除智能化能力"),
            entry("INTELLIGENCE_CAPABILITY_PROMOTED_LIVE", "智能体转上线"),
            entry("IDENTITY_LOGIN", "登录"), entry("IDENTITY_LOGOUT", "退出登录"), entry("IDENTITY_LOGIN_FAILED", "登录失败"),
            entry("IDENTITY_ACCOUNT_CREATED", "创建账号"), entry("IDENTITY_ACCOUNT_UPDATED", "更新账号"),
            entry("IDENTITY_ACCOUNT_ENABLED_CHANGED", "变更账号启用状态"), entry("IDENTITY_PROFILE_UPDATED", "更新个人资料"),
            entry("IDENTITY_PASSWORD_RESET", "重置密码"), entry("IDENTITY_PASSWORD_CHANGED", "修改密码"),
            entry("IDENTITY_LOGIN_NAME_CHANGED", "修改登录名"), entry("IDENTITY_ADMIN_BOOTSTRAPPED", "初始化管理员"),
            entry("IDENTITY_REVIEWER_PROVINCES_UPDATED", "更新审核人省分"), entry("REMINDER_RECIPIENTS_UPDATED", "更新提醒接收人"),
            entry("LIST_CONFIGURATION_UPDATED", "更新列表配置"), entry("LIST_CONFIGURATION_RESET", "重置列表配置"),
            entry("IMPORT_TEMPLATE_UPDATED", "更新导入模板"), entry("IMPORT_TEMPLATE_RESET", "重置导入模板"),
            entry("FEEDBACK_CREATED", "提交意见"), entry("FEEDBACK_HANDLED", "处理意见"), entry("FEEDBACK_DELETED", "删除意见"),
            entry("BACKUP_REQUESTED", "申请备份"), entry("BACKUP_STARTED", "开始备份"), entry("BACKUP_SUCCEEDED", "备份成功"),
            entry("BACKUP_FAILED", "备份失败"), entry("BACKUP_DOWNLOAD_INTENT", "申请下载备份"),
            entry("IMPORT_TASK_UPLOADED", "上传导入任务"), entry("IMPORT_TASK_UPDATED", "更新导入任务"),
            entry("IMPORT_DISCARDED", "丢弃导入任务"), entry("IMPORT_CANCELLED", "取消导入"),
            entry("IMPORT_ROW_UPDATED", "更新导入行"), entry("IMPORT_NAME_UPDATED", "更新导入名称"),
            entry("FAILED_ROWS_EXPORTED", "导出失败行"), entry("BATCH_IMPORT", "批量导入"), entry("BATCH_DELETE", "批量删除"),
            entry("PROJECT_IMPORT_COMPLETED", "商机导入完成"),
            entry("ACCOUNT_IMPORT_COMPLETED", "账号导入完成"),
            entry("PRODUCTION_IMPORT_COMPLETED", "排产导入完成"),
            entry("REVENUE_IMPORT_COMPLETED", "计收导入完成"),
            entry("SNAPSHOT_IMPORT_COMPLETED", "历史快照导入完成"),
            entry("GEWU_DEVICE_IMPORT_COMPLETED", "格物设备导入完成"),
            entry("WANGWU_IMPORT_COMPLETED", "万悟导入完成"),
            entry("AGENTS_LIVE_IMPORT_COMPLETED", "已上线智能体导入完成"),
            entry("AGENTS_DEVELOPMENT_IMPORT_COMPLETED", "开发中智能体导入完成"),
            entry("AGENT_REVIEW_IMPORT_COMPLETED", "智能体评审导入完成"),
            entry("UPLOAD_STARTED", "开始上传"),
            entry("UPLOADED", "上传"),
            entry("DOCUMENT_UPLOAD_STARTED", "开始上传文档"),
            entry("DOCUMENT_UPLOADED", "上传文档"),
            entry("ATTACHMENT_UPLOAD_STARTED", "开始上传附件"),
            entry("ATTACHMENT_UPLOADED", "上传附件"),
            entry("IMAGE_UPLOAD_STARTED", "开始上传图片"),
            entry("IMAGE_UPLOADED", "上传图片"),
            entry("SCREENSHOT_UPLOAD_STARTED", "开始上传截图"),
            entry("SCREENSHOT_UPLOADED", "上传截图"),
            entry("SCREENSHOT_DELETED", "删除截图"),
            entry("MATERIAL_UPLOAD_STARTED", "开始上传材料"),
            entry("MATERIAL_UPLOADED", "上传材料"),
            entry("DOWNLOADED", "下载"),
            entry("DOCUMENT_DELETED", "删除文档"),
            entry("ATTACHMENT_REMOVED", "移除附件"),
            entry("IMAGE_DELETED", "删除图片"),
            entry("MATERIAL_REMOVED", "移除材料"));

    private static final Pattern COUNT = Pattern.compile("\\s*\\d+\\s*条");

    public static String resource(String code) {
        return RESOURCES.getOrDefault(code, code);
    }

    public static String summary(String event, String raw) {
        String label = EVENTS.getOrDefault(event, event);
        if (raw == null || raw.isBlank() || raw.equals(event)) return label;
        if (raw.startsWith(event) && COUNT.matcher(raw.substring(event.length())).matches())
            return label + raw.substring(event.length());
        return raw;
    }

    public static List<String> resourcesMatching(String keyword) { return matching(RESOURCES, keyword); }
    public static List<String> eventsMatching(String keyword) { return matching(EVENTS, keyword); }

    private static List<String> matching(Map<String, String> labels, String keyword) {
        if (keyword == null) return List.of();
        return labels.entrySet().stream().filter(e -> e.getValue().contains(keyword)).map(Map.Entry::getKey).toList();
    }
}
