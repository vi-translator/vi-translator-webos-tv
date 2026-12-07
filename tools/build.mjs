// Packages the app and its service, with LG's ares-package, twice:
// - dist/vi-translator-webos-tv-<version>.ipk: the app as it is, a 1920x1080 window (UHD TVs, and the
//   one to install with Developer Mode on any TV);
// - dist/vi-translator-webos-tv-<version>-720p.ipk: the same app with a 1280x720 window, for LG's
//   Full HD TVs in the LG Content Store (Seller Lounge offers an app on those only with a 1280x720
//   file). Only appinfo.json's resolution and index.html's viewport and <html class="r720"> differ
//   (app.css scales the screen to it).
//
//   node tools/build.mjs                       build
//   node tools/build.mjs --install [device]    build, then install and open the 1920x1080 one on the TV
//                                              set up with ares-setup-device (the default device if
//                                              none is given)
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, renameSync, cpSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** an LG ares tool (from @webos-tools/cli), run with this Node.js */
const run = (name, args) =>
  execFileSync(process.execPath, [join(root, "node_modules", "@webos-tools", "cli", "bin", `${name}.js`), ...args], { cwd: root, encoding: "utf8" });

const appinfo = JSON.parse(readFileSync(join(root, "app", "appinfo.json"), "utf8"));
const dist = join(root, "dist");
const out = join(root, "build");

rmSync(out, { recursive: true, force: true });
rmSync(dist, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
mkdirSync(dist, { recursive: true });

/** packages app folder `app` into dist/<name> */
function pack(app, name) {
  const tmp = join(out, "ipk");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  // (not minified: readable when inspected on the TV with ares-inspect)
  run("ares-package", ["--no-minify", app, join(root, "service"), "-o", tmp]);
  const ipk = readdirSync(tmp).find((f) => f.endsWith(".ipk"));
  renameSync(join(tmp, ipk), join(dist, name));
  console.log(`dist/${name}`);
}

const name = `vi-translator-webos-tv-${appinfo.version}.ipk`;
pack(join(root, "app"), name);

// the 1280x720 copy
const app720 = join(out, "app-720p");
cpSync(join(root, "app"), app720, { recursive: true });
writeFileSync(join(app720, "appinfo.json"), JSON.stringify({ ...appinfo, resolution: "1280x720" }, null, 2) + "\n");
const html = readFileSync(join(app720, "index.html"), "utf8");
const html720 = html
  .replace("<html>", '<html class="r720">')
  .replace('content="width=1920, height=1080"', 'content="width=1280, height=720"');
if (html720 === html || !html720.includes('class="r720"') || !html720.includes("width=1280")) {
  throw new Error("index.html: <html> or the 1920x1080 viewport wasn't found for the 720p package");
}
writeFileSync(join(app720, "index.html"), html720);
pack(app720, `vi-translator-webos-tv-${appinfo.version}-720p.ipk`);

const i = process.argv.indexOf("--install");
if (i >= 0) {
  const device = process.argv[i + 1];
  const d = device ? ["-d", device] : [];
  console.log(run("ares-device", ["--system-info", ...d]).trim());
  console.log(run("ares-install", [...d, join("dist", name)]).trim());
  console.log(run("ares-launch", [...d, appinfo.id]).trim());
}
