# NDI-Java 仓库实施约定

凡修改前端页面、布局、组件或交互，必须组合使用 frontend-design 负责视觉设计与复核，ui-ux-pro-max 完善交互，web-design-guidelines 做最终检查。读取对应 SKILL.md 并执行检查，最终检查必须针对最终代码和页面；发现问题后修复并重新验证。沿用 NDI-Java 现有视觉风格，使用正常及较窄 PC 视口完成真实浏览器验证，保留关键截图和检查记录。当前系统仅用于 PC，不要求手机竖屏测试。技能不可用时如实说明，不得宣称已使用。

保留无关的工作区改动。新增代码按 config、controller、domain、mapper、service、util 职责分层，注释除专有名词外使用中文。实施及验证记录放到 tmp。

交付前按 .github/workflows 执行完整后端与前端验证。验证通过后提交、推送授权分支并核对远端提交，不查询或等待 GitHub Actions。SQLBot 试点副本独立维护。
