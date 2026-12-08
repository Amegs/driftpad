// Look --> light, dark or follow the iPad, an accent colour and a high contrast mode, shared by the library and the editor
import { el, segmented } from "./ui.js";
const KEY = "dp2:theme";
export const ACCENTS = [["indigo", "Indigo", "#3A4EF0", "#8A98FF"], ["teal", "Teal", "#0F8B83", "#4FD1C5"], ["violet", "Violet", "#7A3EE0", "#B794F6"], ["rose", "Rose", "#D2386C", "#FF7AA2"], ["orange", "Orange", "#C95A0A", "#FFA45C"], ["green", "Green", "#1E8A4C", "#5FD38D"], ["graphite", "Graphite", "#3B4252", "#C0C6D4"]];
const mq = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set();
export function getTheme() {
  let t = {}; try { t = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (_) {}
  return Object.assign({ appearance: "auto", accent: "indigo", contrast: false }, t);
}
export const isDark = () => { const t = getTheme(); return t.appearance === "dark" || (t.appearance === "auto" && mq.matches); };
const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
export function applyTheme() {
  const t = getTheme(), root = document.documentElement, dark = isDark();
  if (t.appearance === "auto") delete root.dataset.theme; else root.dataset.theme = t.appearance;
  const a = ACCENTS.find(x => x[0] === t.accent) || ACCENTS[0];
  if (a[0] === "indigo") for (const p of ["--accent", "--accent-soft", "--on-accent"]) root.style.removeProperty(p);
  else { const col = dark ? a[3] : a[2]; root.style.setProperty("--accent", col); root.style.setProperty("--accent-soft", rgba(col, dark ? 0.16 : 0.11)); root.style.setProperty("--on-accent", dark ? "#10131F" : "#FFFFFF"); }
  root.classList.toggle("hc", !!t.contrast);
  listeners.forEach(f => { try { f(); } catch (_) {} });
}
export function setTheme(patch) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(getTheme(), patch))); } catch (_) {} applyTheme(); }
export const onThemeChange = f => listeners.add(f);
if (mq.addEventListener) mq.addEventListener("change", applyTheme);
// the controls, used in the editor settings and the library's Appearance dialog
export function themeControls() {
  const t = getTheme(), wrap = el("div", { class: "theme-ctl" });
  const app = segmented("thApp", [["auto", "Match iPad"], ["light", "Light"], ["dark", "Dark"]], t.appearance, v => setTheme({ appearance: v }));
  const sw = el("div", { class: "accents" });
  for (const [k, label, light, dark] of ACCENTS) {
    const b = el("button", { class: "accent-sw", title: label, "aria-label": label, "aria-pressed": String(t.accent === k) }, el("i", { style: { background: `linear-gradient(135deg, ${light} 50%, ${dark} 50%)` } }));
    b.addEventListener("click", () => { sw.querySelectorAll(".accent-sw").forEach(x => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); setTheme({ accent: k }); });
    sw.append(b);
  }
  const hc = segmented("thHc", [["off", "Normal"], ["on", "High contrast"]], t.contrast ? "on" : "off", v => setTheme({ contrast: v === "on" }));
  wrap.append(el("div", { class: "flabel", text: "Appearance" }), app.node, el("div", { class: "flabel", text: "Accent colour" }), sw, el("div", { class: "flabel", text: "Contrast" }), hc.node,
    el("p", { class: "help", text: "High contrast makes lines, borders and grey text darker, handy in a bright lecture hall." }));
  return wrap;
}
