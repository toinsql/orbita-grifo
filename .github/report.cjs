// Surface the last lines in the check summary even when log downloads are unavailable.
const { spawn } = require("node:child_process");
const [program, ...args] = process.argv.slice(2);
const child = spawn(program, args);
let tail = "";
for (const pipe of [child.stdout, child.stderr]) {
  pipe.on("data", (chunk) => {
    process.stdout.write(chunk);
    tail = (tail + chunk).slice(-1800);
  });
}
child.on("close", (code) => {
  if (code !== 0) {
    console.log("\n::error::" + tail.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A"));
    process.exitCode = code || 1;
  }
});
