// Appends what the terminal sends to a file, one JSON string per read. Used by e2e-in-vscode.mjs.
// Usage: node tools/log-keys.mjs <file>; press q to quit.
import { appendFileSync } from "node:fs";

process.stdin.setRawMode(true);
process.stdout.write("\x1b[?2004hready\r\n"); // ask for bracketed paste, as Claude Code does
process.stdin.on("data", (data) => {
  appendFileSync(process.argv[2], JSON.stringify(data.toString()) + "\n");
  if (data.toString() !== "q") return;
  process.stdout.write("\x1b[?2004l");
  process.exit();
});
