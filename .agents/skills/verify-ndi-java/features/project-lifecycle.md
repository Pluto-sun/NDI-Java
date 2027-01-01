# 项目完整生命周期

## Sub-features

浏览器创建、资料上传、阶段审批、重大变更回退、合同字段清理、终止只读和历史记录。

## How to get to it (user POV)

打开 `/projects/new`，选择隔离种子填报人账号后点“进入项目管理”。角色、组织和审批人由 demo/e2e 种子提供。

## Driving it with Playwright

```sh
.agents/skills/verify-ndi-java/helpers/run.sh opportunities.spec.ts --grep 'lifecycle' --project=desktop
```

复用 `frontend/e2e/opportunities.spec.ts`。通过“项目名称”“客户名称”“客户所属行业”“项目总金额（万元）”“客户需求”“项目负责人”“5G工业专网”“预计金额（万元）”“项目进展”“下一步动作”填写表单，点击“创建项目”，断言进入 `/projects/<UUID>`。用“资料用途”“选择文件”“上传资料”准备后续材料，以“发起阶段推进”“指定审批人”“提交阶段推进申请”提交，通过“查看申请”进入审批详情，切换指定审批人后“审批通过”。

测试按各阶段填写拟招标月份/中标通知书/合同编号与金额，并读取正式详情 API 核对审批前不变、审批后改变。重大变更回退后合同号和签约金额清空；再次推进再终止，合同保留、阶段 TERMINATED。终态提示“项目已终止，历史进展只读。”，追加进展、上传资料和重大变更入口消失，历史表有 8 行。保存 lifecycle-terminated.png 与完整 trace。

## Gotchas

需要 MinIO 可用、种子审批人存在及全部种子脚本完成。当前用例 BIDDING 步骤明确不上传交流方案，不能在报告声称该阶段校验了方案必传；AWARD_NOTICE 上传由真实 UI 驱动。120 秒用例超时不是放宽业务断言的理由。权限/CSRF 验证另跑 SESSION 冒烟，LOCAL_ACTOR 的切换测试账号不能证明正式登录安全性。

同文件的 `workbench-refresh` 需要标准省分授权。默认 `ids.leader` 属于“本地演示省”，不在驾驶舱区划中，刷新后会提示没有可查看的授权省分。单省刷新用例依赖隔离库 `seed-project-e2e.sql` 的浙江省、范围验收乙市和临时省分填报人。
