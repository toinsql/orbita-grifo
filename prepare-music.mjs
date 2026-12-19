import { createHash } from "node:crypto";
import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (
  process.env.VITE_CLIENT === "desktop" ||
  existsSync(".music/yt_dlp/__init__.py")
)
  process.exit(0);
const wheel =
  "https://files.pythonhosted.org/packages/c8/b0/648ddb4e9c0a03af66f85e363f8034def1ca281c48e73118238e00676299/yt_dlp-2026.12.12-py3-none-any.whl";
const data = Buffer.from(
  await (
    await fetch(wheel, { signal: AbortSignal.timeout(30000) })
  ).arrayBuffer(),
);
if (
  createHash("sha256").update(data).digest("hex") !==
  "76b13e5485f34841bf10807be1103bb9d8e0551c0aef9aedbfd0e8eb69d9d974"
)
  throw Error("Invalid music dependency");
mkdirSync(".music", { recursive: true });
writeFileSync(".music/package.zip", data);
execFileSync(process.platform === "win32" ? "python" : "python3", [
  "-m",
  "zipfile",
  "-e",
  ".music/package.zip",
  ".music",
]);
