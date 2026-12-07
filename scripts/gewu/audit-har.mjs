// 仅在操作人员 PC 读取受控 HAR；不会上传文件或输出查询参数、Cookie 值。
import fs from "node:fs";
const [file, mode, publicOrigin, routesFile] = process.argv.slice(2);
if (
    !file ||
    !["direct", "proxy"].includes(mode) ||
    (mode === "proxy" && !publicOrigin)
) {
    console.error(
        "用法：node audit-har.mjs 私有HAR direct|proxy [代理origin] [路径清单]",
    );
    process.exit(2);
}
const target = "https://studio-dmp.cuiot.cn:18085";
const routes = routesFile
    ? fs
          .readFileSync(routesFile, "utf8")
          .split(/\r?\n/)
          .filter((s) => s && !s.startsWith("#"))
    : [];
let entries;
try {
    entries = JSON.parse(fs.readFileSync(file, "utf8")).log.entries;
    if (
        !Array.isArray(entries) ||
        entries.some(
            (e) =>
                !e.request ||
                !e.response ||
                !Array.isArray(e.request.headers) ||
                !Array.isArray(e.response.headers),
        )
    )
        throw new Error();
} catch {
    console.error("HAR 无法解析，请在私有文件中检查，不输出原始内容。");
    process.exit(2);
}
const origins = new Set(),
    paths = new Set(),
    cookies = new Map();
const issues = new Set();
let websocket = 0;
if (!entries.length) issues.add("HAR 没有请求，不能验收");
for (const e of entries) {
    let u;
    try {
        u = new URL(e.request.url);
    } catch {
        issues.add("存在非标准 URL，请在私有 HAR 中检查");
        continue;
    }
    const origin = u.origin.replace(/^ws/, "http");
    origins.add(origin);
    // 路径只输出目录层级；具体资源、查询值和片段都不输出。
    const parts = u.pathname.split("/").filter(Boolean);
    paths.add(
        "/" +
            parts
                .slice(0, Math.min(2, Math.max(0, parts.length - 1)))
                .join("/") +
            "/",
    );
    if (mode === "proxy" && origin !== publicOrigin)
        issues.add("存在绕过代理的外部请求（须逐一确认用途）");
    if (mode === "direct" && origin !== target)
        issues.add("存在其他 origin 依赖，当前固定目标代理尚未覆盖");
    if (
        routes.length &&
        !routes.some((p) => u.pathname.startsWith(p)) &&
        origin === (mode === "direct" ? target : publicOrigin)
    )
        issues.add("存在路径清单未覆盖的请求");
    if (e.response.status >= 400 || e.response.status === 0)
        issues.add("存在失败请求，请在私有 HAR 中核对状态");
    if (
        ["301", "302", "303", "307", "308"].includes(String(e.response.status))
    ) {
        const h = e.response.headers.find(
            (h) => h.name.toLowerCase() === "location",
        );
        if (h) {
            try {
                const loc = new URL(h.value, e.request.url);
                if (mode === "proxy" && loc.origin !== publicOrigin)
                    issues.add("重定向离开代理 origin");
            } catch {
                issues.add("重定向值无法解析");
            }
        }
    }
    const responseCookies = [...(e.response.cookies ?? [])];
    for (const h of e.response.headers.filter(
        (h) => h.name.toLowerCase() === "set-cookie",
    )) {
        const parts = h.value.split(";");
        const name = parts.shift().split("=")[0].trim();
        responseCookies.push({
            name,
            secure: parts.some((v) => v.trim().toLowerCase() === "secure"),
            httpOnly: parts.some((v) => v.trim().toLowerCase() === "httponly"),
        });
    }
    for (const c of responseCookies) {
        cookies.set(c.name, {
            name: c.name,
            secure: !!c.secure,
            httpOnly: !!c.httpOnly,
            sameSite: c.sameSite ?? "",
            rootPath: c.path === "/",
        });
        if (/^(ndi_|xsrf-token$)/i.test(c.name))
            issues.add("目标 Cookie 与 NDI 保留名称冲突");
        if (c.secure && mode === "proxy" && publicOrigin.startsWith("http:"))
            issues.add(
                "HTTP 入口不能可靠使用目标 Secure Cookie，需 HTTPS 或独立站点",
            );
    }
    if (/^wss?:/.test(u.protocol) || e.response.status === 101) websocket++;
    if (
        mode === "proxy" &&
        e.response.headers.some(
            (h) =>
                h.name.toLowerCase() === "content-security-policy" &&
                h.value.includes(target),
        )
    )
        issues.add("CSP 显式依赖目标 origin，需客户支持代理 origin");
    const type = (e.response.content?.mimeType ?? "").toLowerCase();
    if (/\.m?js$/.test(u.pathname) && type.includes("html"))
        issues.add("脚本返回 HTML，可能仍是校验页");
    const text =
        e.response.content?.encoding === "base64"
            ? ""
            : (e.response.content?.text ?? "");
    if (/\$_ts|_\$_j\(/.test(text))
        issues.add("检测到校验页特征，停止适配并联系客户");
    if (mode === "proxy" && text.includes(target))
        issues.add("响应中存在目标绝对地址，须确认是否产生直连；不得盲目替换");
    if (e.request.headers.some((h) => h.name.toLowerCase() === "authorization"))
        issues.add(
            "请求使用 Authorization，需确认目标支持独立认证头；代理不会转发该头",
        );
}
if (
    !entries.some((e) =>
        (e.response.content?.mimeType ?? "").includes("javascript"),
    )
)
    issues.add("未观察到应用脚本，不能将首页探测视作整站验收");
console.log(
    JSON.stringify(
        {
            mode,
            requests: entries.length,
            origins: [...origins],
            directoryCandidates: [...paths],
            cookies: [...cookies.values()],
            websocket,
            issues: [...issues],
            result: issues.size ? "NEEDS_REVIEW" : "SAMPLED_NETWORK_OK",
            note: "HAR 仅覆盖已操作的场景；不含帧数据或完整业务操作时不能宣称整站通过。",
        },
        null,
        2,
    ),
);
if (issues.size) process.exitCode = 1;
