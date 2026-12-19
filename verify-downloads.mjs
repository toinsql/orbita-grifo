import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const manifest = JSON.parse(readFileSync("release.json", "utf8"));
const prefix =
  "https://github.com/toinsql/orbita-grifo/releases/download/" +
  manifest.tag_name +
  "/";
const digests = new Map();
let checksums;
for (const file of manifest.assets) {
  assert.match(file.name, /^[A-Za-z0-9_.-]+$/);
  assert.equal(file.browser_download_url, prefix + file.name);
  const res = await fetch(file.browser_download_url, {
    signal: AbortSignal.timeout(300000),
  });
  assert.equal(res.status, 200, file.name);
  const hash = createHash("sha256");
  let bytes = 0;
  const list = file.name === "SHA256SUMS.txt";
  if (list) checksums = "";
  for await (const data of res.body) {
    hash.update(data);
    bytes += data.byteLength;
    if (list) {
      assert(bytes < 8192);
      checksums += Buffer.from(data).toString("ascii");
    }
  }
  assert.equal(bytes, file.size, file.name);
  const digest = hash.digest("hex");
  assert.equal("sha256:" + digest, file.digest, file.name);
  if (!list) digests.set(file.name, digest);
  console.log(file.name, bytes, digest);
}
assert.equal(digests.size, 3);
assert(checksums);
for (const line of checksums.trim().split(/\r?\n/)) {
  const [digest, name] = line.split("  ");
  assert.equal(digests.get(name), digest, name);
  digests.delete(name);
}
assert.equal(digests.size, 0);
console.log("Release downloads match manifest and SHA256SUMS.txt");
