import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ndi-har-test-"));
const file = path.join(dir, "test.har");
const script = new URL("./audit-har.mjs", import.meta.url).pathname;
const origin = "http://127.0.0.1:18088";
const entry = (suffix, type = "application/javascript") => ({
    request: {
        url: origin + "/studio/publish-app/" + suffix + "?token=NEVER_PRINT_ME",
        headers: [],
    },
    response: {
        status: 200,
        headers: [],
        cookies: [],
        content: { mimeType: type, text: "" },
    },
});
function run(entries) {
    fs.writeFileSync(file, JSON.stringify({ log: { entries } }), {
        mode: 0o600,
    });
    const result = spawnSync(
        process.execPath,
        [script, file, "proxy", origin],
        { encoding: "utf8" },
    );
    assert.ok(!result.stdout.includes("NEVER_PRINT_ME"));
    return result;
}
try {
    assert.equal(run([entry("index.html", "text/html")]).status, 1);
    assert.equal(run([]).status, 1);
    assert.equal(run([entry("app.js")]).status, 0);
    const secure = entry("app.js");
    secure.response.headers = [
        {
            name: "Set-Cookie",
            value: "target=NEVER_PRINT_ME; Secure; HttpOnly; SameSite=None",
        },
    ];
    assert.equal(run([secure]).status, 1);
    const direct = entry("app.js");
    direct.request.url =
        "https://studio-dmp.cuiot.cn:18085/studio/publish-app/app.js?token=NEVER_PRINT_ME";
    assert.equal(run([direct]).status, 1);
    const challenge = entry("app.js");
    challenge.response.content.text = "$_ts = {}";
    assert.equal(run([challenge]).status, 1);
    fs.writeFileSync(file, "NEVER_PRINT_ME {");
    const broken = spawnSync(
        process.execPath,
        [script, file, "proxy", origin],
        { encoding: "utf8" },
    );
    assert.equal(broken.status, 2);
    assert.ok(!broken.stderr.includes("NEVER_PRINT_ME"));
    console.log(
        "通过：HAR 查询值脱敏、空记录/仅首页拒绝、直连、Secure Cookie、校验页及坏文件检测。",
    );
} finally {
    fs.rmSync(dir, { recursive: true, force: true });
}
