import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["src/shell.ts"], bundle: true, platform: "node", format: "esm", write: false });
const { shellEnv, shellArgs, checkShell, isPowerShell } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

test("sets a UTF-8 locale only where none is set", () => {
  assert.equal(shellEnv({}, "darwin").LANG, "en_US.UTF-8");
  assert.equal(shellEnv({}, "linux").LANG, "C.UTF-8");
  assert.equal(shellEnv({}, "win32").LANG, undefined);
  assert.equal(shellEnv({ LANG: "fa_IR.UTF-8" }, "linux").LANG, "fa_IR.UTF-8");
  assert.equal(shellEnv({ LC_ALL: "C" }, "darwin").LANG, undefined);
});

test("starts login shells on macOS", () => {
  assert.deepEqual(shellArgs("/bin/zsh", "darwin"), ["-l"]);
  assert.deepEqual(shellArgs("/usr/local/bin/nu", "darwin"), []);
  assert.deepEqual(shellArgs("/bin/bash", "linux"), []);
});

test("recognizes PowerShell", () => {
  for (const shell of ["powershell.exe", "C:\\Program Files\\PowerShell\\7\\pwsh.exe", "/usr/bin/pwsh"]) assert.ok(isPowerShell(shell), shell);
  for (const shell of ["cmd.exe", "/bin/bash", "C:\\powershell\\bash.exe"]) assert.ok(!isPowerShell(shell), shell);
});

test("reports a missing shell", () => {
  assert.throws(() => checkShell("/nope/missing"), /File not found/);
  checkShell(process.execPath);
  checkShell("bash"); // found on PATH by the pty
});
