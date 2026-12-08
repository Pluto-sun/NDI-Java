import { chromium } from "../../frontend/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const browser = await chromium.launch({ headless: true });
const origin = "http://127.0.0.1:18088";
const dir = new URL(
    "../../tmp/gewu-proxy-acceptance-2026-12-07/",
    import.meta.url,
).pathname;
try {
    const context = await browser.newContext();
    const page = await context.newPage();
    for (const path of [
        "/external/gewu/",
        "/studio/publish-app/app.js",
        "/studio/publish-app/data",
    ])
        assert.equal((await context.request.get(origin + path)).status(), 401);
    assert.equal(
        (await context.request.get(origin + "/_ndi/gewu-auth")).status(),
        404,
    );
    assert.equal(
        (
            await context.request.get(origin + "/external/gewu/", {
                headers: {
                    Authorization: "forged",
                    "X-NDI-Actor-Id": "forged",
                },
            })
        ).status(),
        401,
    );
    await context.addCookies([
        {
            name: "ndi_session",
            value: "fixture-session",
            url: origin,
            httpOnly: true,
        },
        { name: "XSRF-TOKEN", value: "ndi-csrf", url: origin },
    ]);
    const gate = await context.request.get(
        origin + "/external/gewu/?url=https://example.com/",
        { maxRedirects: 0 },
    );
    assert.equal(gate.status(), 302);
    assert.ok(gate.headers().location.startsWith("/studio/"));
    assert.ok(!gate.headers().location.includes("example.com"));
    // 模拟公网 8010 映射至内部监听端口，跳转不能改用内部端口。
    for (const path of [
        "/external/gewu",
        "/external/gewu/",
        "/studio/publish-app/redirect",
    ]) {
        const response = await context.request.get(origin + path, {
            maxRedirects: 0,
            headers: { Host: "mapped.invalid:8010" },
        });
        assert.ok(response.headers().location.startsWith("/"));
        assert.equal(
            new URL(response.headers().location, "http://mapped.invalid:8010")
                .port,
            "8010",
        );
    }
    assert.equal(
        (
            await context.request.post(origin + "/studio/publish-app/data", {
                headers: { Origin: "http://mapped.invalid:8010" },
            })
        ).status(),
        200,
    );
    const seen = [];
    page.on("request", (r) => seen.push(r.url()));
    await page.goto(origin + "/external/gewu/");
    await page.waitForFunction(
        () =>
            document.querySelector("#socket")?.textContent === "实时连接已代理",
    );
    assert.ok(
        !(await page.evaluate(() => document.cookie)).includes("ndi_session"),
    );
    assert.equal(await page.locator("#token").textContent(), "入口参数可见");
    const data = JSON.parse(await page.locator("#result").textContent());
    assert.match(data.cookie, /target_cookie=fixture-target/);
    assert.doesNotMatch(data.cookie, /ndi_session|XSRF/);
    assert.equal(data.authorization, "");
    assert.equal(data.host, "studio-dmp.cuiot.cn:18085");
    assert.ok(seen.every((url) => url.startsWith(origin + "/")));
    const echo = await context.request.get(
        origin + "/studio/publish-app/data",
        {
            headers: {
                Authorization: "NDI-sensitive",
                "X-NDI-Actor-Id": "forged",
            },
        },
    );
    assert.equal((await echo.json()).authorization, "");
    assert.equal((await echo.json()).actor, "");
    assert.equal(
        (
            await context.request.post(origin + "/studio/publish-app/data", {
                headers: { Origin: "http://evil.invalid" },
            })
        ).status(),
        403,
    );
    const redirect = await context.request.get(
        origin + "/studio/publish-app/redirect",
        { maxRedirects: 0 },
    );
    assert.ok(redirect.headers().location.startsWith("/studio/"));
    const outside = await context.request.get(
        origin + "/studio/publish-app/outside",
        { maxRedirects: 0 },
    );
    assert.equal(outside.headers().location, undefined);
    assert.match(
        (
            await context.request.get(origin + "/studio/publish-app/secure")
        ).headers()["set-cookie"],
        /Secure/,
    );
    assert.ok(
        (await context.request.get(page.url())).headers()[
            "content-security-policy"
        ],
    );
    for (const width of [1440, 1120]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({
            path: dir + "proxy-fixture-" + width + ".png",
        });
    }
    execFileSync("docker", [
        "exec",
        process.env.GEWU_FIXTURE_CONTAINER,
        "node",
        "-e",
        "fetch('http://127.0.0.1:8080/expire').then(r=>r.text())",
    ]);
    assert.equal((await page.reload()).status(), 401);
    assert.equal(
        (
            await context.request.get(origin + "/studio/publish-app/data")
        ).status(),
        401,
    );
    await context.clearCookies();
    assert.equal(
        (await context.request.get(origin + "/external/gewu/")).status(),
        401,
    );
    console.log(
        "通过：真实 Chromium 执行 CSS/JS/动态分块、数据、图片及实时连接；HTTP 会话鉴权与退出后刷新拦截。此结果仅针对本地替身。",
    );
} finally {
    await browser.close();
}
