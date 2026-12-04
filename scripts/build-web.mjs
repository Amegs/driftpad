// Copies the web app into www/ for the native iPad build and adds Capacitor's
// small runtime plus the Share and Filesystem plugins (used for the share sheet).
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

rmSync("www", { recursive: true, force: true });
mkdirSync("www/vendor/cap", { recursive: true });
for (const p of ["index.html", "manifest.webmanifest", "css", "js", "vendor", "icons"]) cpSync(p, `www/${p}`, { recursive: true });

const cap = {
  "capacitor.js": "node_modules/@capacitor/core/dist/capacitor.js",
  "synapse.js": "node_modules/@capacitor/synapse/dist/synapse.js",
  "share.js": "node_modules/@capacitor/share/dist/plugin.js",
  "filesystem.js": "node_modules/@capacitor/filesystem/dist/plugin.js"
};
for (const [name, src] of Object.entries(cap)) cpSync(src, `www/vendor/cap/${name}`);
// the Filesystem plugin looks for a global called "synapse"
writeFileSync("www/vendor/cap/synapse.js", readFileSync("www/vendor/cap/synapse.js", "utf8") + "\nwindow.synapse = window.synapse || window.outsystemsSynapse;\n");

const tags = Object.keys(cap).map(n => `<script src="vendor/cap/${n}"></script>`).join("\n");
const html = readFileSync("www/index.html", "utf8").replace('<script src="vendor/pdf.min.js" defer></script>', tags + '\n<script src="vendor/pdf.min.js" defer></script>');
if (!html.includes("vendor/cap/capacitor.js")) throw new Error("Couldn't add the Capacitor scripts to index.html");
writeFileSync("www/index.html", html);
console.log("www/ ready");
