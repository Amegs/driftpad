import * as db from "./db.js";
import { applyTheme } from "./theme.js";
applyTheme();
import { initHome, showHome, openById } from "./home.js";

async function boot() {
  initHome();
  db.persist();
  const m = /^#f=([\w-]+)$/.exec(location.hash);
  if (!(m && await openById(m[1]))) await showHome();
  document.body.classList.add("ready");
}
boot().catch(e => {
  console.error(e);
  const n = document.getElementById("bootError");
  if (n) { n.hidden = false; n.textContent = "Driftpad couldn't start: " + (e && e.message ? e.message : e) + ". Try closing and reopening the app."; }
});

// offline support --> caches the app so it still opens without wifi
const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
if ("serviceWorker" in navigator && location.protocol !== "file:" && !native) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").then(reg => {
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w && w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) {
            const t = document.getElementById("toast");
            if (t) { t.textContent = "Driftpad was updated. Close and reopen it to get the new version."; t.hidden = false; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 6000); }
          }
        });
      });
    }).catch(() => {});
  });
}
