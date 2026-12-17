// Packages the helper for players (round 1421): dist/SmashyHelper/ holds SmashyHelper.exe (Node's single-executable
// form, switched to a windowless program) and app/ (helper.mjs and the two packages it needs, Windows x64 only), then
// zips it to dist/smashy-helper-windows.zip for the GitHub release. Run: node build.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const dist = path.join(here, "dist");
const out = path.join(dist, "SmashyHelper");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "app", "node_modules"), { recursive: true });

// The program's own code: load helper.mjs from app/ next to the .exe.
fs.writeFileSync(
  path.join(dist, "sea-main.cjs"),
  `const path = require("node:path");
const { createRequire } = require("node:module");
createRequire(path.join(path.dirname(process.execPath), "app", "main.cjs"))("./helper.mjs");
`,
);
fs.copyFileSync(path.join(here, "helper.mjs"), path.join(out, "app", "helper.mjs"));
fs.writeFileSync(path.join(out, "app", "package.json"), JSON.stringify({ type: "module" }));
for (const pkg of ["usb", "node-gyp-build", "ws"]) fs.cpSync(path.join(here, "node_modules", pkg), path.join(out, "app", "node_modules", pkg), { recursive: true });
// usb: keep only the Windows x64 build and what loads it.
const usbDir = path.join(out, "app", "node_modules", "usb");
for (const d of fs.readdirSync(path.join(usbDir, "prebuilds"))) if (d !== "win32-x64") fs.rmSync(path.join(usbDir, "prebuilds", d), { recursive: true });
for (const d of ["libusb", "src", "test", "tsc"]) fs.rmSync(path.join(usbDir, d), { recursive: true, force: true });

// The single executable.
const exe = path.join(out, "SmashyHelper.exe");
fs.writeFileSync(path.join(dist, "sea-config.json"), JSON.stringify({ main: path.join(dist, "sea-main.cjs"), output: exe, disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ["--build-sea", path.join(dist, "sea-config.json")], { stdio: "inherit" });

// Windowless: set the PE header's subsystem from console (3) to Windows GUI (2).
const buf = fs.readFileSync(exe);
const pe = buf.readUInt32LE(0x3c);
const at = pe + 24 + 68; // optional header + Subsystem
if (buf.readUInt16LE(at) !== 3) throw new Error("unexpected subsystem " + buf.readUInt16LE(at));
buf.writeUInt16LE(2, at);
fs.writeFileSync(exe, buf);

fs.writeFileSync(
  path.join(out, "README.txt"),
  `Smashy helper: lets smashy.gg use a GameCube adapter that's set up for Slippi or Dolphin.

1. Unzip this folder somewhere you'll keep it (for example Documents).
2. Open SmashyHelper.exe once. Windows may say "Windows protected your PC": click More info, then Run anyway.
3. Smashy's controller page opens. Turn the helper on and off there; it never starts with Windows.

Slippi always comes first: while Slippi is open, the helper leaves the adapter to it.
To remove it: run SmashyHelper.exe --remove, then delete this folder.
`,
);
// Windows' virus scanner holds a new .exe for a few seconds: try the zip again until it lets go.
const zip = path.join(dist, "smashy-helper-windows.zip");
for (let i = 0; ; i++) {
  try {
    fs.rmSync(zip, { force: true });
    execFileSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe"), ["-a", "-c", "-f", zip, "-C", dist, "SmashyHelper"], { stdio: "pipe" });
    break;
  } catch (e) {
    if (i >= 20) throw e;
    execFileSync(process.execPath, ["-e", "setTimeout(() => {}, 3000)"]);
  }
}
console.log("built", zip, (fs.statSync(zip).size / 1e6).toFixed(1), "MB");
