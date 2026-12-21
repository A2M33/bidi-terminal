// Drives a running VS Code (started with --remote-debugging-port and this
// extension under --extensionDevelopmentPath): opens a BiDi Terminal, runs a
// command with Persian output and saves a screenshot.
// Usage: CMD="..." node tools/check-in-vscode.mjs <playwright-core path> <port> <screenshot.png>
import { pathToFileURL } from "node:url";

const [pwPath, port = "9334", shot = "vscode.png"] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(pwPath).href);

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("workbench"));
if (!page) throw new Error("no VS Code window found");
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));

// First start shows a sign-in dialog; skip it.
const skip = page.getByText("Continue without Signing In");
if (await skip.count()) {
  await skip.click();
  await page.waitForTimeout(1000);
  const started = page.getByText("Get Started", { exact: true });
  if (await started.count()) await started.click();
  await page.waitForTimeout(1000);
}

if (!process.env.SKIP_OPEN) {
  await page.keyboard.press("F1");
  await page.waitForTimeout(500);
  await page.keyboard.insertText("New BiDi Terminal");
  await page.waitForTimeout(800);
  await page.keyboard.press("Enter");
}

// The terminal lives in a nested webview iframe.
let frame;
for (let i = 0; i < 40 && !frame; i++) {
  await page.waitForTimeout(500);
  for (const f of page.frames()) {
    if (await f.locator(".xterm").count().catch(() => 0)) frame = f;
  }
}
if (!frame) throw new Error("BiDi Terminal webview not found");
await page.waitForTimeout(3000);

await frame.locator(".xterm").click();
const cmd = process.env.CMD ?? "echo 'سلام دنیا، این یک تست است'";
await page.keyboard.insertText(cmd);
await page.keyboard.press("Enter");
await page.waitForTimeout(3000);

const state = await frame.evaluate(() => ({
  rows: document.querySelector(".xterm-rows") ? "dom" : "webgl",
  canvas: document.querySelectorAll(".xterm canvas").length,
}));
console.log("renderer:", JSON.stringify(state));
await page.screenshot({ path: shot });
console.log(logs.filter((l) => /bidi|error/i.test(l)).slice(0, 15).join("\n"));
await browser.close();
