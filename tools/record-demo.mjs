// Records docs/demo.gif in a real VS Code on Windows: the same commands in the
// built-in terminal (left) and in BiDi Terminal (right).
// Usage: node tools/record-demo.mjs <playwright-core index.mjs> <portable VS Code folder> <empty work folder>
// Needs git and ffmpeg on PATH and a free drive letter X:.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [pwPath, vscodeDir, workDir] = process.argv.slice(2).map((p) => path.resolve(p));
const { chromium } = await import(pathToFileURL(pwPath).href);
const extension = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 9336;
if (existsSync("X:\\")) throw new Error("drive X: is in use");
if (existsSync(path.join(vscodeDir, "data"))) throw new Error("remove the data folder from the VS Code folder first");

const demo = path.join(workDir, "demo");
const frames = path.join(workDir, "frames");
mkdirSync(demo, { recursive: true });
mkdirSync(frames, { recursive: true });
const git = (...args) => execFileSync("git", ["-C", demo, "-c", "user.name=demo", "-c", "user.email=demo@example.com", "-c", "commit.gpgsign=false", ...args], { stdio: "ignore" });
git("init", "-q");
git("config", "core.pager", "cat");
for (const [file, message] of [
  ["گزارش ماهانه.pdf", "گزارش ماهانه اضافه شد"],
  ["فاکتور-آذر.xlsx", "اصلاح جمع فاکتور در invoice.ts"],
  ["یادداشت ۱۴۰۵.txt", "رفع خطای ورود کاربر"],
]) {
  writeFileSync(path.join(demo, file), "");
  git("add", "-A");
  git("commit", "-q", "-m", message);
}
const settingsFile = path.join(workDir, "user", "User", "settings.json");
mkdirSync(path.dirname(settingsFile), { recursive: true });
writeFileSync(
  settingsFile,
  JSON.stringify({
    "workbench.startupEditor": "none",
    "workbench.activityBar.location": "hidden",
    "workbench.statusBar.visible": false,
    "workbench.secondarySideBar.defaultVisibility": "hidden",
    "security.workspace.trust.enabled": false,
    "telemetry.telemetryLevel": "off",
    "update.mode": "none",
    "chat.disableAIFeatures": true,
    "terminal.integrated.fontSize": 17,
    "terminal.integrated.shellIntegration.enabled": false,
    "terminal.integrated.defaultProfile.windows": "Windows PowerShell",
  })
);

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
for (const k of Object.keys(env)) if (k.startsWith("VSCODE_")) delete env[k];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 45000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const value = await Promise.resolve(fn()).catch(() => undefined);
    if (value) return value;
  }
  throw new Error(`timed out: ${what}`);
}

execFileSync("subst", ["X:", demo]);
let browser;
let page;
let code;
try {
  code = spawn(
    path.join(vscodeDir, "Code.exe"),
    ["X:\\", `--extensionDevelopmentPath=${extension}`, `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(workDir, "user")}`, `--extensions-dir=${path.join(workDir, "ext")}`, "--skip-welcome", "--skip-release-notes", "--force-device-scale-factor=1.5"],
    { env, stdio: "ignore" }
  );
  // Connect once the window exists: a connection made earlier may never see it.
  await until("VS Code window", async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).some((t) => t.url.includes("workbench")));
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  page = await until("workbench page", () => browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("workbench")));
  const skip = page.getByText("Continue without Signing In");
  if (await skip.waitFor({ timeout: 3000 }).then(() => true, () => false)) await skip.click();
  await until("workbench", () => page.locator(".monaco-workbench .part.editor").count());
  await sleep(2000);

  const command = async (name) => {
    await page.keyboard.press("F1");
    await sleep(400);
    await page.keyboard.insertText(name);
    await sleep(700);
    await page.keyboard.press("Enter");
    await sleep(1200);
  };
  await command("View: Toggle Primary Side Bar Visibility");
  await command("Terminal: Create New Terminal in Editor Area");
  const left = page.locator(".terminal-editor .xterm, .editor-instance .xterm").first();
  await left.waitFor({ timeout: 15000 });
  await command("View: New Editor Group to the Right");
  await command("BiDi Terminal: New BiDi Terminal");
  const frame = await until("BiDi Terminal", async () => {
    for (const f of page.frames()) if (f !== page.mainFrame() && (await f.locator(".xterm").count().catch(() => 0))) return f;
  });
  const right = frame.locator(".xterm");
  await sleep(2500);

  // Keep the machine's own command history out of the picture, and the demo out of the history.
  for (const pane of [left, right]) {
    await pane.click();
    await page.keyboard.insertText("Set-PSReadLineOption -HistorySaveStyle SaveNothing; try { Set-PSReadLineOption -PredictionSource None } catch {}");
    await page.keyboard.press("Enter");
    await sleep(1500);
  }
  for (const pane of [left, right]) {
    await pane.click();
    await page.keyboard.insertText("cls");
    await page.keyboard.press("Enter");
    await sleep(800);
  }

  const shots = [];
  let recording = true;
  const recorder = (async () => {
    while (recording) {
      const at = Date.now();
      const file = path.join(frames, `${String(shots.length).padStart(4, "0")}.png`);
      await page.screenshot({ path: file });
      shots.push({ file, at });
      await sleep(Math.max(0, 80 - (Date.now() - at)));
    }
  })();
  const type = async (pane, text) => {
    await pane.click();
    for (const c of text) {
      await page.keyboard.insertText(c);
      await sleep(45);
    }
    await page.keyboard.press("Enter");
    await sleep(1100);
  };
  await sleep(500);
  for (const text of ["ls -Name", "git log --oneline"]) {
    await type(left, text);
    await type(right, text);
  }
  await sleep(2500);
  recording = false;
  await recorder;

  const box = await page.locator(".part.editor").boundingBox();
  const ratio = await page.evaluate(() => devicePixelRatio);
  const list = shots.map((s, i) => `file '${s.file.replace(/\\/g, "/")}'\nduration ${(((shots[i + 1]?.at ?? s.at + 1500) - s.at) / 1000).toFixed(3)}`).join("\n");
  writeFileSync(path.join(workDir, "frames.txt"), list + `\nfile '${shots.at(-1).file.replace(/\\/g, "/")}'\n`);
  const px = (n) => Math.round(n * ratio);
  // Cut the empty right side of each pane so the text stays readable in a README.
  const pane = (x) => `crop=${px(460)}:${px(240)}:${px(x)}:${px(box.y)}`;
  const panes = (stack) => `split[l][r];[l]${pane(box.x)}[a];[r]${pane(box.x + box.width / 2)}[b];[a][b]${stack}`;
  for (const [name, stack] of [["demo.gif", "hstack"], ["demo-stacked.gif", "vstack"]]) execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(workDir, "frames.txt"), "-vf", `${panes(stack)},fps=12,split[c][d];[c]palettegen=max_colors=64:stats_mode=full[p];[d][p]paletteuse=dither=none:diff_mode=rectangle`, path.join(workDir, name)]);
  console.log(`${shots.length} frames`);
} catch (error) {
  await page?.screenshot({ path: path.join(workDir, "failed.png") }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => undefined);
  // Code.exe starts helper processes; end them all.
  if (code?.pid) try { execFileSync("taskkill", ["/PID", String(code.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
  await sleep(1500);
  execFileSync("subst", ["X:", "/D"]);
}
