// End-to-end check in a real VS Code on Windows, macOS or Linux: "Open in BiDi Terminal" on a
// folder, web and file links, find, restart after exit, and the error for a wrong shell path.
// There must be no "data" folder next to the VS Code executable: portable mode ignores the test's settings.
// Linux needs xclip.
// Opens a page of a local test server in your default browser and replaces the clipboard.
// Usage: node tools/e2e-in-vscode.mjs <playwright-core index.mjs> <VS Code executable> <empty work folder>
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [pwPath, executable, workDir] = process.argv.slice(2).map((p) => path.resolve(p));
const { chromium } = await import(pathToFileURL(pwPath).href);
const extension = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 9335;
if (existsSync(path.join(path.dirname(executable), "data"))) throw new Error("remove the data folder next to the VS Code executable first");
const windows = process.platform === "win32";
const mac = process.platform === "darwin";
const mod = mac ? "Meta" : "Control";

/** The same steps for PowerShell and for bash or zsh. */
const sh = windows
  ? {
      cwdTo: (file) => `[IO.File]::WriteAllText('${file}', (Get-Location).Path)`,
      clipboardTo: (file) => `[IO.File]::WriteAllText('${file}', (Get-Clipboard))`,
      show: (...lines) => ["cls", ...lines.map((l) => `'${l}'`)].join("; "),
      list: "ls -Name",
      missing: "C:\\nope\\missing.exe",
    }
  : {
      cwdTo: (file) => `pwd > '${file}'`,
      clipboardTo: (file) => `${mac ? "pbpaste" : "xclip -o -selection clipboard"} > '${file}'`,
      show: (...lines) => ["clear", ...lines.map((l) => `echo '${l}'`)].join("; "),
      list: "ls",
      missing: "/nope/missing",
    };

const demo = path.join(workDir, "demo");
const folder = path.join(demo, "گزارش‌ها");
mkdirSync(folder, { recursive: true });
for (const f of ["گزارش ماهانه.pdf", "یادداشت ۱۴۰۵.txt"]) writeFileSync(path.join(folder, f), "");
writeFileSync(path.join(folder, "برنامه.py"), "one\ntwo\nthree\nfour\n");
const settingsFile = path.join(workDir, "user", "User", "settings.json");
mkdirSync(path.dirname(settingsFile), { recursive: true });
const settings = (extra = {}) =>
  writeFileSync(
    settingsFile,
    JSON.stringify({ "workbench.startupEditor": "none", "window.menuStyle": "custom", "security.workspace.trust.enabled": false, "telemetry.telemetryLevel": "off", "update.mode": "none", "git.enabled": false, "workbench.secondarySideBar.defaultVisibility": "hidden", "chat.disableAIFeatures": true, "terminal.integrated.fontSize": 16, ...extra })
  );
settings();

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
for (const k of Object.keys(env)) if (k.startsWith("VSCODE_")) delete env[k];
// An app started from the Dock or a desktop menu may get no locale.
if (!windows) for (const k of ["LANG", "LC_ALL", "LC_CTYPE"]) delete env[k];
const code = spawn(
  executable,
  [demo, ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--extensionDevelopmentPath=${extension}`, `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(workDir, "user")}`, `--extensions-dir=${path.join(workDir, "ext")}`, "--skip-welcome", "--skip-release-notes", `--force-device-scale-factor=${process.env.SCALE ?? 2}`],
  { env, stdio: "ignore", detached: !windows }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 45000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const value = await Promise.resolve(fn()).catch(() => undefined);
    if (value) return value;
  }
  throw new Error(`timed out: ${what}`);
}

let browser;
let server;
let page;
try {
  // Connect once the window exists: a connection made earlier may never see it.
  await until("VS Code window", async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).some((t) => t.url.includes("workbench")));
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  page = await until("workbench page", () => browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("workbench")));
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
    const item = page.getByText("Open in BiDi Terminal", { exact: true });
    // The Explorer may be up before VS Code has loaded the extension's menu entry.
    await until("the menu entry", async () => {
      await page.keyboard.press("Escape");
      await page.locator(".explorer-folders-view .monaco-list-row", { hasText: name }).first().click({ button: "right" });
      return item.waitFor({ timeout: 3000 }).then(() => true);
    });
    // VS Code ignores a click that comes right after the menu opens.
    await sleep(600);
    await item.click();
    const all = await until("terminal webview", async () => ((await terminals()).length > before ? terminals() : undefined));
    await sleep(3000);
    return all;
  };
  const marker = (name) => path.join(workDir, name);
  const cwdFrom = (name) => until(name, () => existsSync(marker(name)) && readFileSync(marker(name), "utf8").trim());
  const report = (name) => sh.cwdTo(marker(name));

  const skip = page.getByText("Continue without Signing In");
  if (await skip.waitFor({ timeout: 4000 }).then(() => true, () => false)) await skip.click();
  await until("Explorer row", () => page.locator(".explorer-folders-view .monaco-list-row", { hasText: "گزارش" }).count());

  const [frame] = await openHere("گزارش");
  await frame.locator(".xterm").click();
  await run(report("first.txt"));
  if ((await cwdFrom("first.txt")) !== folder) throw new Error("started in the wrong folder");
  console.log("ok: opens in the folder picked in the Explorer");
  await run(sh.list);
  await sleep(1500);
  await page.screenshot({ path: marker("1-open-here.png") });
  if (!windows) {
    await run(`locale charmap > '${marker("charmap.txt")}'`);
    const charmap = await cwdFrom("charmap.txt");
    if (charmap !== "UTF-8") throw new Error(`the shell's character set is ${charmap}`);
    console.log("ok: the shell uses UTF-8");
  }

  // A link inside right-to-left text: find it by hovering, then Ctrl+click both ends.
  // The default browser must ask this server for the page.
  let visits = 0;
  server = createServer((req, res) => {
    if (req.url === "/fa") visits++;
    res.end("ok");
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  await run(sh.show(`مستندات http://127.0.0.1:${server.address().port}/fa را ببینید`));
  await sleep(1500);
  const screen = await frame.locator(".xterm-screen").boundingBox();
  const linkInFirstRow = async () => {
    const found = [];
    for (let x = 4; x < Math.min(screen.width, 560); x += 8) {
      await page.mouse.move(screen.x + x, screen.y + 9);
      await sleep(40);
      if (await frame.locator(".xterm-cursor-pointer").count()) found.push(x);
    }
    if (found.length < 5) throw new Error("no link found");
    return found;
  };
  const hits = await linkInFirstRow();
  await page.screenshot({ path: marker("4-link.png") });
  const at = (x) => page.mouse.click(screen.x + x, screen.y + 9);
  await at(hits[2]);
  await sleep(3000);
  if (visits) throw new Error("a plain click opened the link");
  for (const x of [hits[1], hits.at(-2)]) {
    const before = visits;
    await page.keyboard.down(mod);
    await page.mouse.move(screen.x + x, screen.y + 9);
    await sleep(200);
    await at(x);
    await page.keyboard.up(mod);
    await until("the browser to open the link", () => visits > before);
  }
  console.log(`ok: Ctrl+click opens a link in right-to-left text (columns at ${hits[0]}-${hits.at(-1)} px)`);
  await frame.locator(".xterm").click({ position: { x: 300, y: 300 } });

  // File links: a position inside right-to-left text, then a name with a space.
  const openFileLink = async (line, screenshot) => {
    await run(sh.show(line));
    await sleep(1500);
    const found = await linkInFirstRow();
    await page.screenshot({ path: marker(screenshot) });
    await page.keyboard.down(mod);
    await at(found[Math.floor(found.length / 2)]);
    await page.keyboard.up(mod);
  };
  const backToTerminal = async () => {
    await page.locator(".tab", { hasText: "BiDi Terminal" }).first().click();
    await frame.locator(".xterm").click({ position: { x: 300, y: 300 } });
  };
  await openFileLink("خطا در برنامه.py:3:2 پیدا شد", "6-file-link.png");
  await page.getByText("Ln 3, Col 2").waitFor({ timeout: 10000 });
  await page.screenshot({ path: marker("7-file-open.png") });
  await backToTerminal();
  await openFileLink("یادداشت ۱۴۰۵.txt", "8-file-with-space.png");
  await page.locator(".tab.active", { hasText: "یادداشت ۱۴۰۵.txt" }).waitFor({ timeout: 10000 });
  await backToTerminal();
  console.log("ok: Ctrl+click opens a file at its line, also when the name has a space");

  // Find: the newest match first, Enter goes up. The case of the copied text tells the matches apart.
  await run(sh.show("Report سلام", "report دنیا"));
  await sleep(1500);
  const input = frame.locator("#find input");
  const copied = async (name) => {
    await page.keyboard.press("Escape");
    await page.keyboard.press(`${mod}+c`);
    await sleep(500);
    await run(sh.clipboardTo(marker(name)));
    return cwdFrom(name);
  };
  await page.keyboard.press(`${mod}+f`);
  await input.waitFor({ timeout: 5000 });
  await page.keyboard.insertText("nothing like this");
  await frame.getByText("No results").waitFor({ timeout: 5000 });
  await input.fill("دنیا");
  await sleep(500);
  if (await frame.getByText("No results").count()) throw new Error("Persian text not found");
  await page.screenshot({ path: marker("5-find.png") });
  await input.fill("REPORT");
  const newest = await copied("newest.txt");
  await run(sh.show("Report سلام", "report دنیا"));
  await sleep(1500);
  await page.keyboard.press(`${mod}+f`);
  await input.fill("REPORT");
  await page.keyboard.press("Enter");
  const older = await copied("older.txt");
  if (newest !== "report" || older !== "Report") throw new Error(`find order: ${newest}, ${older}`);
  console.log("ok: Ctrl+F finds the newest match, Enter the one above it");

  // VS Code's scrollback setting: the first of 100 lines is found, and is gone after a limit of 10 lines.
  await run(sh.show("top-line", ...Array.from({ length: 100 }, (_, i) => `row ${i}`)));
  await sleep(1500);
  await page.keyboard.press(`${mod}+f`);
  await input.fill("top-line");
  await sleep(500);
  if (await frame.getByText("No results").count()) throw new Error("the first line is missing before the scrollback limit");
  await page.keyboard.press("Escape");
  settings({ "terminal.integrated.scrollback": 10, "terminal.integrated.cursorStyle": "line" });
  await sleep(2000);
  await page.screenshot({ path: marker("9-cursor-line.png") });
  await page.keyboard.press(`${mod}+f`);
  await input.fill("");
  await input.fill("top-line");
  await frame.getByText("No results").waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  settings();
  await sleep(1500);
  console.log("ok: follows VS Code's scrollback setting");

  // Keys for programs with their own editor. The clipboard holds "Report" from the find check.
  await run(`node '${path.join(extension, "tools", "log-keys.mjs")}' '${marker("keys.txt")}'`);
  await sleep(2500);
  await page.keyboard.press("Shift+Enter");
  await sleep(500);
  if (!mac) await page.keyboard.press(windows ? "Control+v" : "Control+Shift+v");
  await sleep(1500);
  await page.keyboard.press("q");
  await until("the key log", () => readFileSync(marker("keys.txt"), "utf8").includes('"q"'));
  const keys = readFileSync(marker("keys.txt"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).join("");
  if (keys !== `\n${mac ? "" : "\x1b[200~Report\x1b[201~"}q`) throw new Error(`wrong keys: ${JSON.stringify(keys)}`);
  console.log(`ok: Shift+Enter sends a new line${mac ? "" : ", the paste key pastes once"}`);
  await sleep(1000);

  await run("exit 3");
  await sleep(2500);
  await page.screenshot({ path: marker("2-exit.png") });
  await page.keyboard.press("Enter");
  await sleep(3000);
  await run(report("second.txt"));
  if ((await cwdFrom("second.txt")) !== folder) throw new Error("restarted in the wrong folder");
  console.log("ok: Enter starts the shell again in the same folder");

  settings({ "bidiTerminal.shell": sh.missing });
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
  server?.close();
  server?.closeAllConnections();
  await browser?.close().catch(() => undefined);
  // VS Code starts helper processes; end them all.
  try {
    if (windows) execFileSync("taskkill", ["/PID", String(code.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-code.pid, "SIGKILL");
  } catch {}
}
