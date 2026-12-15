import { fileURLToPath } from "node:url";
import base from "../../../../frontend/playwright.config";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const evidence = process.env.NDI_VERIFY_EVIDENCE;
if (!evidence) throw new Error("请通过 helpers/run.sh 执行验证");

export default {
  ...base,
  testDir:
    root +
    (process.env.NDI_E2E_AUTH_MODE === "SESSION"
      ? "frontend/e2e/session"
      : "frontend/e2e"),
  globalSetup: fileURLToPath(new URL("./doctor.mjs", import.meta.url)),
  outputDir: evidence + "/results",
  reporter: [
    ["list"],
    ["html", { outputFolder: evidence + "/report", open: "never" }],
  ],
  use: { ...base.use, trace: "on", screenshot: "on" },
  webServer: { ...base.webServer, cwd: root + "frontend" },
};
