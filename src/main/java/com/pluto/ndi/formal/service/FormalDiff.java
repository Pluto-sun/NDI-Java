package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.FormalData.*;
import java.util.*;

final class FormalDiff {
    static Approval summary(Ticket t,boolean reviewer,boolean detail) {
        if (t.type().equals("IMPORT") || t.type().equals("DELETE")) {
            var items=new ArrayList<BatchItem>();
            var provinces=new LinkedHashSet<String>();
            var total=java.math.BigDecimal.ZERO;
            for (var change:t.changes()) {
                var snapshot=change.after()==null?change.before():change.after();
                var data=snapshot.data();
                provinces.add(snapshot.province());
                if (data.contractAmount() != null) total=total.add(data.contractAmount());
                if (detail) items.add(new BatchItem((Boolean.TRUE.equals(data.bizNoFallback())?"合同编号（业务编号兜底） ":"合同编号 ")+data.refNo(),
                        data.unifiedName(),change.after()==null?"软删":change.before()==null?"新增":"覆盖",data.contractAmount()));
            }
            String count=t.changes().size()+" 条";
            return new Approval(t.id(),t.version(),t.type(),t.type().equals("IMPORT")?"正式项目批量导入":"正式项目批量软删",
                    t.id().toString(),String.join("、",provinces),t.applicant(),t.submittedAt(),t.status(),
                    "共 "+count+"，合同总额 "+total+" 万元",true,List.of(),items,reviewer && "PENDING".equals(t.status()),null,null);
        }
        var c=t.changes().getFirst();
        var d=c.after().data();
        var diffs=new ArrayList<Diff>();
        if (detail) {
            var before=values(c.before());
            values(c.after()).forEach((key,value)->{
                if (!Objects.equals(before.get(key),value))
                    diffs.add(new Diff(key,Objects.toString(before.get(key),"—"),Objects.toString(value,"—")));
            });
        }
        return new Approval(t.id(),t.version(),t.type(),d.unifiedName(),
                (Boolean.TRUE.equals(d.bizNoFallback())?"合同编号（业务编号兜底） ":"合同编号 ")+d.refNo(),c.after().province(),t.applicant(),
                t.submittedAt(),t.status(),"合同总额 "+d.contractAmount()+" 万元，四类签约 "+d.products().total()+" 万元",
                false,diffs,List.of(),reviewer && "PENDING".equals(t.status()),null,null);
    }

    private static Map<String,Object> values(Snapshot snapshot) {
        Map<String,Object> out=new LinkedHashMap<>();
        if (snapshot==null) return out;
        var d=snapshot.data();
        out.put("编号状态",Boolean.TRUE.equals(d.bizNoFallback())?"业务编号兜底":"正式合同号");
        out.put("编号",d.refNo());
        out.put("统一项目名称",d.unifiedName());
        out.put("名称锁定",d.confirmName()?"是":"否");
        out.put("合同名称",d.contractName());
        out.put("签约项目来源组织",d.sourceOrg());
        out.put("签约项目来源省分",d.sourceProvince());
        out.put("签约计收归属省分",snapshot.province());
        out.put("归属地市",snapshot.city());
        out.put("客户名称",d.customerName());
        out.put("负责人",d.owner());
        out.put("行业",d.industryCode());
        out.put("应用场景",d.scenario());
        out.put("签约主体",d.signEntity());
        out.put("签约日期",d.signDate());
        out.put("合同总额（万元）",d.contractAmount());
        var p = d.products();
        out.put("5G（万元）",p==null ? null : p.net5g());
        out.put("格物（万元）",p==null ? null : p.gewu());
        out.put("工业大数据（万元）",p==null ? null : p.bigData());
        out.put("万悟（万元）",p==null ? null : p.wangwu());
        return out;
    }
}
