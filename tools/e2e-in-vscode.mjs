// End-to-end check in a real VS Code on Windows: "Open in BiDi Terminal" on a
// folder, restart after exit, and the error for a wrong shell path.
// The VS Code folder must not hold a "data" folder: portable mode ignores the test's settings.
// Usage: node tools/e2e-in-vscode.mjs <playwright-core index.mjs> <portable VS Code folder> <empty work folder>
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [pwPath, vscodeDir, workDir] = process.argv.slice(2).map((p) => path.resolve(p));
const { chromium } = await import(pathToFileURL(pwPath).href);
const extension = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 9335;
if (existsSync(path.join(vscodeDir, "data"))) throw new Error("remove the data folder from the VS Code folder first");

const demo = path.join(workDir, "demo");
const folder = path.join(demo, "گزارش‌ها");
mkdirSync(folder, { recursive: true });
for (const f of ["گزارش ماهانه.pdf", "یادداشت ۱۴۰۵.txt"]) writeFileSync(path.join(folder, f), "");
const settingsFile = path.join(workDir, "user", "User", "settings.json");
mkdirSync(path.dirname(settingsFile), { recursive: true });
const settings = (extra = {}) =>
  writeFileSync(
    settingsFile,
    JSON.stringify({ "workbench.startupEditor": "none", "security.workspace.trust.enabled": false, "telemetry.telemetryLevel": "off", "update.mode": "none", "chat.disableAIFeatures": true, "terminal.integrated.fontSize": 16, ...extra })
  );
settings();

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
for (const k of Object.keys(env)) if (k.startsWith("VSCODE_")) delete env[k];
const code = spawn(
  path.join(vscodeDir, "Code.exe"),
  [demo, `--extensionDevelopmentPath=${extension}`, `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(workDir, "user")}`, `--extensions-dir=${path.join(workDir, "ext")}`, "--skip-welcome", "--skip-release-notes", "--force-device-scale-factor=2"],
  { env, stdio: "ignore" }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const value = await Promise.resolve(fn()).catch(() => undefined);
    if (value) return value;
  }
  throw new Error(`timed out: ${what}`);
}

let browser;
let page;
try {
  browser = await until("VS Code debug port", () => chromium.connectOverCDP(`http://127.0.0.1:${port}`));
  page = await until("workbench window", () => browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("workbench")));
  const terminals = async () => {
    const found = [];
    for (const f of page.frames()) if (await f.locator(".xterm").count().catch(() => 0)) found.push(f);
    return found;
  };
  const run = async (text) => {
    await page.keyboard.insertText(text);
    await page.keyboard.press("Enter");
  };
  const openHere = async (name) => {
    const before = (await terminals()).length;
    await page.locator(".explorer-folders-view .monaco-list-row", { hasText: name }).first().click({ button: "right" });
    await page.getByText("Open in BiDi Terminal", { exact: true }).click();
    const all = await until("terminal webview", async () => ((await terminals()).length > before ? terminals() : undefined));
    await sleep(3000);
    return all;
  };
  const marker = (name) => path.join(workDir, name);
  const cwdFrom = (name) => until(name, () => existsSync(marker(name)) && readFileSync(marker(name), "utf8").trim());
  const report = (name) => `[IO.File]::WriteAllText('${marker(name)}', (Get-Location).Path)`;

  const skip = page.getByText("Continue without Signing In");
  if (await skip.waitFor({ timeout: 4000 }).then(() => true, () => false)) await skip.click();
  await until("Explorer row", () => page.locator(".explorer-folders-view .monaco-list-row", { hasText: "گزارش" }).count());

  const [frame] = await openHere("گزارش");
  await frame.locator(".xterm").click();
  await run(report("first.txt"));
  if ((await cwdFrom("first.txt")) !== folder) throw new Error("started in the wrong folder");
  console.log("ok: opens in the folder picked in the Explorer");
  await run("ls -Name");
  await sleep(1500);
  await page.screenshot({ path: marker("1-open-here.png") });

  await run("exit 3");
  await sleep(2500);
  await page.screenshot({ path: marker("2-exit.png") });
  await page.keyboard.press("Enter");
  await sleep(3000);
  await run(report("second.txt"));
  if ((await cwdFrom("second.txt")) !== folder) throw new Error("restarted in the wrong folder");
  console.log("ok: Enter starts the shell again in the same folder");

  settings({ "bidiTerminal.shell": "C:\\nope\\missing.exe" });
  await sleep(1500);
  const all = await openHere("گزارش");
  await all.find((f) => f !== frame).locator(".xterm").click();
  await run(report("dead.txt"));
  await sleep(2500);
  if (existsSync(marker("dead.txt"))) throw new Error("the wrong shell setting was not used");
  await page.screenshot({ path: marker("3-bad-shell.png") });
  settings();
  await sleep(1500);
  await page.keyboard.press("Enter");
  await sleep(3000);
  await run(report("third.txt"));
  await cwdFrom("third.txt");
  console.log("ok: a wrong shell path can be fixed and retried with Enter (see 3-bad-shell.png for the message)");
} catch (error) {
  await page?.screenshot({ path: path.join(workDir, "failed.png") }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => undefined);
  code.kill();
}
