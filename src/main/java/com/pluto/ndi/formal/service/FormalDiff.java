package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.FormalData.*;
import java.util.*;

final class FormalDiff {
    static Approval summary(Ticket t,boolean reviewer,boolean detail) {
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
                ("BIZ".equals(d.refType())?"业务编号 ":"合同编号 ")+d.refNo(),c.after().province(),t.applicant(),
                t.submittedAt(),t.status(),"合同总额 "+d.contractAmount()+" 万元，四类签约 "+d.products().total()+" 万元",
                t.changes().size()>1,diffs,reviewer && "PENDING".equals(t.status()));
    }

    private static Map<String,Object> values(Snapshot snapshot) {
        Map<String,Object> out=new LinkedHashMap<>();
        if (snapshot==null) return out;
        var d=snapshot.data();
        out.put("编号类型","BIZ".equals(d.refType())?"业务编号":"合同编号");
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
        out.put("5G（万元）",d.products().net5g());
        out.put("格物（万元）",d.products().gewu());
        out.put("工业大数据（万元）",d.products().bigData());
        out.put("万悟（万元）",d.products().wangwu());
        return out;
    }
}
