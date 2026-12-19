import server from "./server.cjs";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
mkdirSync("test-output", { recursive: true });
server.listen(0, "127.0.0.1");
await once(server, "listening");
process.env.URL = "http://127.0.0.1:" + server.address().port;
if (process.platform === "win32")
  process.env.CHROMIUM ??=
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
try {
  const names = process.argv.slice(2);
  for (const file of names.length
    ? names
    : [
        "test",
        "call-audio-test",
        "lounge-test",
        "navigation-test",
        "profile-ui-test",
        "soundboard-ui-test",
        "mobile-test",
        "stage-test",
        "deck-ui-test",
        "governance-ui-test",
        "media-ui-test",
      ]) {
    console.log("Running", file);
    const child = spawn(process.execPath, [file + ".mjs"], {
      stdio: "inherit",
      timeout: 120000,
    });
    const [code] = await once(child, "exit");
    if (code !== 0) process.exitCode = 1;
  }
} finally {
  server.close();
}
