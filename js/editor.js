// The editor --> one engine for both infinite canvases and page based documents (PDFs or notebooks)
import * as db from "./db.js";
import * as G from "./geom.js";
import * as pdfm from "./pdfm.js";
import * as MX from "./mathx.js";
import { latexToText, textToLatex, texToPlain } from "./mqtex.js";
import * as ENG from "./eng.js";
import { isDark, onThemeChange, themeControls } from "./theme.js";
import * as STUDY from "./study.js";
import * as CIR from "./circuit.js";
import { $, el, icon, iconBtn, toast, confirmDialog, promptDialog, menu, closeMenu, pickFile, choiceDialog, shareFiles, safeName, segmented, modal } from "./ui.js";

// ---------- constants + preferences ----------
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const INK = ["#1D2232", "#2356E4", "#D7343C", "#138654", "#E8890C", "#7146D4"];
const HLC = ["#FFE14D", "#7CF29A", "#FF8CC6", "#7CD3FF", "#FFB259", "#C9A6FF"];
const SIZES = { pen: [1.2, 2, 3, 4.5, 7], hl: [10, 16, 24, 34], shape: [1.5, 2.5, 4, 6], text: [14, 18, 24, 36, 54], eraser: [8, 16, 30] };
const ZMIN = 1e-7, ZMAX = 1e9, DOC_ZMIN = 0.05, GAP = 28, LH = 1.3;
const TOOLS = [["pen", "Pen", "P"], ["hl", "Highlighter", "H"], ["eraser", "Eraser", "E"], ["lasso", "Select", "S"], ["shape", "Shapes", "R"], ["text", "Text", "T"], ["math", "Math", "M"]];
const MORE_TOOLS = [["laser", "Laser", "laser"], ["tape", "Study tape", "tape"], ["sticky", "Sticky note", "sticky"], ["picker", "Eyedropper", "picker"], ["circuit", "Circuit", "circuit"]];
const PEN_TYPES = [["fountain", "Fountain pen"], ["ball", "Ballpoint"], ["brush", "Brush"], ["pencil", "Pencil"], ["marker", "Marker"]];
const TAPE_COLORS = ["#F2B84B", "#7FB6EE", "#EE8FB0", "#8ECF9B", "#B9A3EE", "#9AA3B5"];
const NOTE_COLORS = ["#FFE76E", "#FFC2D4", "#BDE3FF", "#C8F0BF", "#FFD1A1", "#E4D7FF"];
const PAPERS = [["dots", "Dots"], ["grid", "Grid"], ["lines", "Lines"], ["graph", "Graph"], ["iso", "Isometric"], ["music", "Music"], ["blank", "Blank"]];
const TONES = [["auto", "Match iPad", null], ["mist", "Mist", "#F7F8FA"], ["white", "White", "#FFFFFF"], ["cream", "Cream", "#FBF6EA"], ["sand", "Sand", "#F3ECDD"], ["sage", "Sage", "#EDF2EA"], ["sky", "Sky", "#EAF2FB"], ["blush", "Blush", "#FBEFF1"], ["slate", "Slate", "#2B303B"], ["blueprint", "Blueprint", "#1D3A66"], ["chalk", "Chalkboard", "#23372E"], ["night", "Night", "#16181D"]];
const TEMPLATES = [["ruled", "Ruled"], ["narrow", "Narrow"], ["grid", "Grid"], ["graph", "Graph"], ["dots", "Dots"], ["iso", "Isometric"], ["cornell", "Cornell"], ["music", "Music"], ["blank", "Blank"]];
const NOTE_FS = 17;
const MATH_FONT = '"Iowan Old Style", "Palatino Linotype", Palatino, "Cambria Math", Cambria, Georgia, serif';
const SHAPE_LABELS = { line: "Line", arrow: "Arrow", arrow2: "Double arrow", rect: "Rectangle", round: "Rounded rectangle", ellipse: "Ellipse", triangle: "Triangle", diamond: "Diamond", star: "Star", hexagon: "Hexagon" };

const DEFAULT_PREFS = {
  tool: "pen", pen: "fountain", color: { pen: INK[0], hl: HLC[0], shape: INK[1], text: INK[0], tape: TAPE_COLORS[0], sticky: NOTE_COLORS[0], math: INK[0], circuit: INK[0] },
  size: { pen: 1, hl: 1, shape: 1, text: 1, eraser: 1 }, eraseMode: "partial", shape: "rect", shapeFill: false,
  hlStraight: false, snap: true, finger: "auto", rotate: { canvas: true, doc: false }, paper: "dots", tone: "auto",
  tpl: "ruled", custom: [], optsHidden: false, mathKb: true, part: "resistor", partLabels: true, hw: "off", hwLang: "en",
  presets: [{ tool: "pen", pen: "fountain", col: INK[0], size: 1 }, { tool: "pen", pen: "ball", col: INK[1], size: 1 }, { tool: "pen", pen: "fountain", col: INK[2], size: 2 }, { tool: "hl", pen: "hl", col: HLC[0], size: 1 }]
};
function loadPrefs() {
  let p = {}; try { p = JSON.parse(localStorage.getItem("dp2:prefs") || "{}"); } catch (_) {}
  const out = Object.assign({}, DEFAULT_PREFS, p);
  for (const k of ["color", "size", "rotate"]) out[k] = Object.assign({}, DEFAULT_PREFS[k], p[k] || {});
  return out;
}
const prefs = loadPrefs();
const savePrefs = () => { try { localStorage.setItem("dp2:prefs", JSON.stringify(prefs)); } catch (_) {} };
let penSeen = (() => { try { return localStorage.getItem("dp2:pen") === "1"; } catch (_) { return false; } })();
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

// ---------- state ----------
let node = null, onCloseCb = null, isOpen = false;
const S = { mode: "canvas", cam: { cx: 0, cy: 0, z: 1, r: 0 }, list: [], map: new Map(), maxZ: 0, sel: new Set(), undo: [], redo: [], pages: [], pageMap: new Map(), dirty: false, layers: [], activeLayer: null,
  mathRes: new Map(), mathScope: new Map(), mathVer: 0, mathSig: "", marks: [], hw: [], recs: [], pdfText: {}, bg: { paper: "dots", tone: "auto" } };
let W = 0, H = 0, DPR = 1, cosR = 1, sinR = 0;
let cv, ov, ctx, octx;
const mctx = document.createElement("canvas").getContext("2d");
let clipboard = null;

const darkScheme = { get matches() { return isDark(); }, addEventListener: (_t, f) => onThemeChange(f) }; // follows the app's own Light / Dark choice too
function toneColor() { const t = TONES.find(x => x[0] === S.bg.tone); return t && t[2] ? t[2] : (darkScheme.matches ? "#16181D" : "#F7F8FA"); }
const darkPaper = () => S.mode === "canvas" && G.luminance(toneColor()) < 0.4;
const inkCache = new Map();
function ink(col, adapt) {
  if (!adapt) return col;
  let v = inkCache.get(col);
  if (!v) { v = G.luminance(col) < 0.2 ? "#ECEEF3" : col; inkCache.set(col, v); }
  return v;
}

// ---------- items ----------
function mathLayout(it) {
  const res = (S.mathRes && S.mathRes.get(it.id)) || [];
  const cs = canvasStepRows(it);
  const key = it.lines.join("\n") + "|" + it.size + "|" + res.map(r => r.cls + r.show).join("\n") + "|" + cs.join(",") + "|" + cs.map(i => res[i] && res[i].steps ? res[i].steps.length : 0).join(",");
  if (it._m && it._m.k === key) return it._m;
  const size = it.size, lh = size * 1.5, rows = []; let w = 0;
  it.lines.forEach((line, i) => {
    const expr = MX.ready() ? MX.pretty(line) : line, r = res[i] || { show: "", cls: "" };
    mctx.font = `400 ${size}px ${MATH_FONT}`; const ew = mctx.measureText(expr).width;
    let rw = 0;
    if (r.show) { mctx.font = r.cls === "note" ? `italic 400 ${size * 0.6}px ${FONT}` : `500 ${size * 0.86}px ${MATH_FONT}`; rw = mctx.measureText(r.show).width; }
    rows.push({ expr, ew, r }); w = Math.max(w, ew + (r.show ? size * 0.75 + rw : 0));
  });
  let h = Math.max(1, it.lines.length) * lh;
  const steps = [], stepTop = h + size * 0.35;
  if (cs.length) {
    // steps under the block --> titles in small sans, maths in the same serif as the block
    const fonts = { head: `650 ${size * 0.46}px ${FONT}`, title: `600 ${size * 0.5}px ${FONT}`, text: `400 ${size * 0.46}px ${FONT}`, rule: `italic 400 ${size * 0.6}px ${MATH_FONT}`, math: `400 ${size * 0.72}px ${MATH_FONT}`, final: `600 ${size * 0.76}px ${MATH_FONT}` };
    const sizes = { head: 0.46, title: 0.5, text: 0.46, rule: 0.6, math: 0.72, final: 0.76 };
    let y = stepTop;
    const push = (t, text, d) => { if (!text || steps.length > 400) return; const fs = size * sizes[t], lhh = fs * (t === "title" || t === "head" ? 1.7 : 1.45); mctx.font = fonts[t]; const x = size * 0.45 + d * size * 0.9; steps.push({ t, text, x, y: y + lhh / 2, font: fonts[t] }); y += lhh; w = Math.max(w, x + mctx.measureText(text).width); };
    const many = cs.length > 1 || it.lines.filter(l => l.trim()).length > 1;
    for (const i of cs) {
      const r = res[i];
      if (many) push("head", `STEPS · LINE ${i + 1}`, 0);
      const walk = (list, d) => { for (const st of list) { push("title", st.title, d); if (st.text) push("text", st.text, d); if (st.rule) push("rule", texToPlain(st.rule), d); if (st.note) push("text", texToPlain(st.note), d); if (st.math) push(st.final ? "final" : "math", texToPlain(st.math), d); if (st.mat) for (const row of st.mat.rows) push("math", "[ " + row.map(v => v.padStart(4)).join(" ") + " ]", d); if (st.table) { push("text", st.table.head.join("   "), d); for (const row of st.table.rows) push("math", row.join("   "), d); } if (st.sub) walk(st.sub, d + 1); } };
      walk(r.steps, 0); y += size * 0.4;
    }
    h = y;
  }
  it._m = { k: key, w: Math.max(w, size * 2), h, lh, rows, steps, stepTop };
  return it._m;
}
// which lines of a block show their steps on the canvas
function canvasStepRows(it) {
  if (!it.cSteps) return [];
  const res = (S.mathRes && S.mathRes.get(it.id)) || [];
  return Object.keys(it.cSteps).filter(k => it.cSteps[k]).map(Number).filter(i => res[i] && res[i].steps && res[i].steps.length).sort((a, b) => a - b);
}
function wrapText(it, maxW, fs) {
  const key = it.text + "|" + maxW + "|" + fs;
  if (it._wrap && it._wrap.k === key) return it._wrap.lines;
  mctx.font = `500 ${fs}px ${FONT}`; const out = [];
  for (const para of it.text.split("\n")) {
    let line = "";
    for (const word of para.split(/(\s+)/)) {
      const t = line + word;
      if (mctx.measureText(t).width > maxW && line.trim()) { out.push(line.trimEnd()); line = word.trimStart(); } else line = t;
    }
    out.push(line);
  }
  it._wrap = { k: key, lines: out }; return out;
}
function measure(it) {
  if (it.t === "mx") return mathLayout(it);
  if (it._m && it._m.k === it.text + "|" + it.size) return it._m;
  mctx.font = `500 ${it.size}px ${FONT}`;
  const lines = it.text.split("\n"); let w = 0;
  for (const l of lines) w = Math.max(w, mctx.measureText(l).width);
  it._m = { k: it.text + "|" + it.size, w, h: lines.length * it.size * LH };
  return it._m;
}
const pathFor = it => it._path || (it._path = it.t === "s" ? G.strokePath(it) : G.shapePath(it));
const wbox = it => G.worldBox(it, measure);
function invalidateShape(it) { G.invalidateShape(it); it._m = null; }
function insertItem(it) {
  if (S.map.has(it.id)) return;
  if (rec && !it.rec && it.t !== "pdf" && it.t !== "im") { it.rec = rec.id; it.rt = Date.now() - rec.start; }
  if (typeof it.z !== "number") it.z = ++S.maxZ;
  S.maxZ = Math.max(S.maxZ, it.z);
  let lo = 0, hi = S.list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (S.list[m].z <= it.z) lo = m + 1; else hi = m; }
  S.list.splice(lo, 0, it); S.map.set(it.id, it);
  G.invalidateGeom(it);
}
function removeItem(it) {
  if (!S.map.has(it.id)) return;
  const i = S.list.indexOf(it); if (i >= 0) S.list.splice(i, 1);
  S.map.delete(it.id); S.sel.delete(it.id);
}
const uid = () => db.uid("i");
const isInk = it => it.t === "s" || it.t === "sh" || it.t === "tx" || it.t === "mx" || it.t === "nt" || it.t === "tp" || it.t === "cc";
const isErasable = isInk;
const layerOf = it => S.layers.find(l => l.id === it.ly) || S.layers[0];
const editable = it => { const l = layerOf(it); return !l || (!l.hidden && !l.locked); };
function layerAlpha(id) { const l = S.layers.find(x => x.id === id); return l && l.opacity != null ? l.opacity : 1; }

// ---------- pages (documents only) ----------
function layoutPages(initial) {
  let y = 0; S.pageMap = new Map();
  for (const p of S.pages) { p._x = -p.w / 2; p._y = y; y += p.h + GAP; S.pageMap.set(p.id, p); }
  if (initial) return;
  for (const it of S.list) {
    if (!it.pg) continue;
    const p = S.pageMap.get(it.pg); if (!p) continue;
    const dx = p._x - it._pgx, dy = p._y - it._pgy;
    if (dx || dy) { it.ox += dx; it.oy += dy; it._pgx = p._x; it._pgy = p._y; G.invalidateGeom(it); }
  }
}
function docBounds() {
  if (!S.pages.length) return { x0: -300, y0: 0, x1: 300, y1: 800 };
  let x0 = Infinity, x1 = -Infinity; for (const p of S.pages) { x0 = Math.min(x0, p._x); x1 = Math.max(x1, p._x + p.w); }
  const last = S.pages[S.pages.length - 1];
  return { x0, y0: 0, x1, y1: last._y + last.h };
}
function pageAt(x, y) {
  let best = null, bd = Infinity;
  for (const p of S.pages) {
    if (x >= p._x && x <= p._x + p.w && y >= p._y && y <= p._y + p.h) return p;
    const dy = y < p._y ? p._y - y : y > p._y + p.h ? y - p._y - p.h : 0;
    if (dy < bd) { bd = dy; best = p; }
  }
  return best;
}
function assignPage(it) {
  if (S.mode !== "doc") return;
  const b = wbox(it), p = pageAt((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
  if (!p) { it.pg = null; return; }
  it.pg = p.id; it._pgx = p._x; it._pgy = p._y;
}
function currentPageIndex() {
  if (!S.pages.length) return -1;
  const c = s2w(W / 2, H / 2), p = pageAt(c.x, c.y);
  return Math.max(0, S.pages.indexOf(p));
}

// ---------- camera ----------
function w2s(x, y) { const dx = (x - S.cam.cx) * S.cam.z, dy = (y - S.cam.cy) * S.cam.z; return { x: W / 2 + dx * cosR - dy * sinR, y: H / 2 + dx * sinR + dy * cosR }; }
function s2w(x, y) { const dx = (x - W / 2) / S.cam.z, dy = (y - H / 2) / S.cam.z; return { x: S.cam.cx + dx * cosR + dy * sinR, y: S.cam.cy - dx * sinR + dy * cosR }; }
let camSaveTimer = 0;
function camUpdated() {
  const c = S.cam;
  c.z = G.clamp(c.z, S.mode === "doc" ? DOC_ZMIN : ZMIN, ZMAX);
  cosR = Math.cos(c.r); sinR = Math.sin(c.r);
  if (S.mode === "doc") {
    const b = docBounds();
    c.cx = G.clamp(c.cx, b.x0, b.x1); c.cy = G.clamp(c.cy, b.y0, b.y1);
  }
  invalidate(); updateZoomUI(); positionText(); positionMathCard(); scheduleDetail(); updatePageIndicator(); noteCamSettled();
  clearTimeout(camSaveTimer); camSaveTimer = setTimeout(() => node && lsSet("dp2:cam:" + node.id, Object.assign({ W }, S.cam)), 400);
}
function panScreen(dx, dy) {
  S.cam.cx -= (dx * cosR + dy * sinR) / S.cam.z;
  S.cam.cy -= (-dx * sinR + dy * cosR) / S.cam.z;
  camUpdated();
}
function zoomAt(sx, sy, f) {
  const w = s2w(sx, sy);
  S.cam.z = G.clamp(S.cam.z * f, S.mode === "doc" ? DOC_ZMIN : ZMIN, ZMAX);
  const dx = (sx - W / 2) / S.cam.z, dy = (sy - H / 2) / S.cam.z;
  S.cam.cx = w.x - (dx * cosR + dy * sinR); S.cam.cy = w.y - (-dx * sinR + dy * cosR);
  camUpdated();
}
function rotateAt(sx, sy, da) {
  const w = s2w(sx, sy);
  S.cam.r = normAngle(S.cam.r + da); cosR = Math.cos(S.cam.r); sinR = Math.sin(S.cam.r);
  const dx = (sx - W / 2) / S.cam.z, dy = (sy - H / 2) / S.cam.z;
  S.cam.cx = w.x - (dx * cosR + dy * sinR); S.cam.cy = w.y - (-dx * sinR + dy * cosR);
  camUpdated();
}
const normAngle = a => { a = a % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; };
function animateCam(target, ms = 260) {
  const from = Object.assign({}, S.cam), t0 = performance.now();
  let dr = normAngle(target.r - from.r);
  const lz0 = Math.log(from.z), lz1 = Math.log(target.z);
  const step = now => {
    const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
    S.cam = { cx: from.cx + (target.cx - from.cx) * e, cy: from.cy + (target.cy - from.cy) * e, z: Math.exp(lz0 + (lz1 - lz0) * e), r: from.r + dr * e };
    camUpdated(); if (t < 1) requestAnimationFrame(step); else if (typeof lastSettled !== "undefined") lastSettled = { cx: S.cam.cx, cy: S.cam.cy, z: S.cam.z, r: S.cam.r };
  };
  requestAnimationFrame(step);
}
function fitView() {
  pushView();
  if (S.mode === "doc") {
    const i = Math.max(0, currentPageIndex()), p = S.pages[i]; if (!p) return;
    const z = Math.min((W - 48) / p.w, (H - 140) / p.h * 3, 4);
    animateCam({ cx: 0, cy: p._y + (H / 2 - 92) / z, z, r: 0 });
    return;
  }
  const items = S.list; if (!items.length) { animateCam({ cx: 0, cy: 0, z: 1, r: 0 }); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
  const z = Math.min((W - 80) / (x1 - x0 || 1), (H - 200) / (y1 - y0 || 1));
  animateCam({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - 30 / z, z: G.clamp(z, ZMIN, 4), r: 0 });
}

// ---------- rendering ----------
let raf = 0, needMain = true, detailWants = [];
function invalidate() { needMain = true; if (!raf && isOpen) raf = requestAnimationFrame(frame); }
function invalidateOverlay() { if (!raf && isOpen) raf = requestAnimationFrame(frame); }
pdfm.setUpdateHandler(() => invalidate());
function frame() {
  raf = 0;
  if (needMain) { needMain = false; detailWants = []; renderScene(ctx, { cam: S.cam, W, H, dpr: DPR }, { detail: true, skip: editing && editing.it ? editing.it.id : null }); }
  renderOverlay(); positionSelbar();
  if (laser.trails.length) invalidateOverlay();
}

// Draws the background, pages and items for any camera into any 2D context
// opts --> transparent, pages (false = skip), filter(it), detail (collect detail wants), skip(id), pdfOverride(it) --> canvas
function renderScene(c, v, o = {}) {
  const { cam, W: vw, H: vh, dpr } = v, cr = Math.cos(cam.r), sr = Math.sin(cam.r);
  const fw = (x, y) => { const dx = (x - cam.cx) * cam.z, dy = (y - cam.cy) * cam.z; return [vw / 2 + dx * cr - dy * sr, vh / 2 + dx * sr + dy * cr]; };
  const inv = (sx, sy) => { const dx = (sx - vw / 2) / cam.z, dy = (sy - vh / 2) / cam.z; return [cam.cx + dx * cr + dy * sr, cam.cy - dx * sr + dy * cr]; };
  const cs = [inv(0, 0), inv(vw, 0), inv(vw, vh), inv(0, vh)];
  const vb = { x0: Math.min(...cs.map(p => p[0])), y0: Math.min(...cs.map(p => p[1])), x1: Math.max(...cs.map(p => p[0])), y1: Math.max(...cs.map(p => p[1])) };
  const setT = (ox, oy, u, rot) => { const k = cam.z * u * dpr, th = cam.r + rot, a = Math.cos(th) * k, b = Math.sin(th) * k; const [sx, sy] = fw(ox, oy); c.setTransform(a, b, -b, a, sx * dpr, sy * dpr); };
  const dark = darkPaper();
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (o.transparent) c.clearRect(0, 0, vw * dpr, vh * dpr);
  else drawBackground(c, v, fw, vb, dark, o.plain);

  const visibleRegion = (toLocalFn, w, h) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [wx, wy] of cs) { const l = toLocalFn(wx, wy); x0 = Math.min(x0, l.x); x1 = Math.max(x1, l.x); y0 = Math.min(y0, l.y); y1 = Math.max(y1, l.y); }
    const px = (x1 - x0) * 0.08, py = (y1 - y0) * 0.08;
    x0 = Math.max(0, x0 - px); y0 = Math.max(0, y0 - py); x1 = Math.min(w, x1 + px); y1 = Math.min(h, y1 + py);
    if (x1 <= x0 || y1 <= y0) return null;
    const q = Math.max((x1 - x0) / 64, 1e-9); // quantize the region so tiny pans can reuse the same render
    return { x0: Math.floor(x0 / q) * q, y0: Math.floor(y0 / q) * q, x1: Math.min(w, Math.ceil(x1 / q) * q), y1: Math.min(h, Math.ceil(y1 / q) * q) };
  };
  const drawPdf = (blob, page, rot, w, h, scale, toLocalFn, override) => {
    c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
    if (override) {
      const r = override.region;
      if (r) c.drawImage(override.canvas, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); else c.drawImage(override.canvas, 0, 0, w, h);
      return;
    }
    const bm = pdfm.bitmap(blob, page, rot, w, h, scale);
    if (bm) c.drawImage(bm.canvas, 0, 0, w, h);
    if (o.detail && scale > pdfm.maxLevel(w, h) * 1.02) {
      const d = pdfm.detail(blob, page, rot);
      if (d) c.drawImage(d.canvas, d.region.x0, d.region.y0, d.region.x1 - d.region.x0, d.region.y1 - d.region.y0);
      const region = visibleRegion(toLocalFn, w, h);
      if (region) detailWants.push({ blob, page, rot, region, scale: Math.min(scale, 600, 4096 / Math.max(region.x1 - region.x0, region.y1 - region.y0)) });
    }
  };

  // pages
  if (S.mode === "doc" && o.pages !== false) {
    for (const p of S.pages) {
      if (p._x > vb.x1 || p._x + p.w < vb.x0 || p._y > vb.y1 || p._y + p.h < vb.y0) continue;
      setT(p._x, p._y, 1, 0);
      if (!o.plain) { c.shadowColor = "rgba(15,20,35,.16)"; c.shadowBlur = 14 * dpr; c.shadowOffsetY = 2 * dpr; }
      c.fillStyle = "#fff"; c.fillRect(0, 0, p.w, p.h);
      c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
      if (p.kind === "pdf") drawPdf(p.blob, p.index, p.rot, p.w, p.h, cam.z * dpr, (wx, wy) => ({ x: wx - p._x, y: wy - p._y }), o.pdfOverride && o.pdfOverride("p:" + p.id));
      else drawTemplate(c, p.tpl, p.w, p.h, cam.z);
    }
  }
  // items get drawn layer by layer (bottom first), and inside a layer: pictures/PDF --> highlighter --> everything else
  const lightUnder = S.mode === "doc" || !dark;
  const vis = [];
  for (const it of S.list) {
    if (it.id === o.skip || (o.filter && !o.filter(it))) continue;
    const b = wbox(it);
    if (b.x1 < vb.x0 || b.x0 > vb.x1 || b.y1 < vb.y0 || b.y0 > vb.y1) continue;
    if ((b.x1 - b.x0) * cam.z < 0.25 && (b.y1 - b.y0) * cam.z < 0.25) continue;
    vis.push(it);
  }
  for (const ly of S.layers) {
    if (ly.hidden) continue;
    const alpha = ly.opacity == null ? 1 : ly.opacity;
    for (let pass = 0; pass < 4; pass++) {
      for (const it of vis) {
        if (it.ly !== ly.id) continue;
        const L = (it.t === "pdf" || it.t === "im" || it.t === "gr") ? 0 : (it.t === "s" && it.pen === "hl") ? 1 : it.t === "tp" ? 3 : 2;
        if (L !== pass) continue;
        setT(it.ox, it.oy, it.u, it.rot);
        if (it.t === "pdf") {
          c.globalAlpha = alpha;
          drawPdf(it.blob, it.page, 0, it.w, it.h, cam.z * it.u * dpr, (wx, wy) => G.toLocal(it, wx, wy), o.pdfOverride && o.pdfOverride("i:" + it.id));
          c.globalAlpha = 1;
        } else drawItem(c, it, dark && S.mode === "canvas", lightUnder, alpha * replayAlpha(it), cam.z * it.u * dpr);
      }
    }
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
}
// graphite grain for the pencil brush --> small noise tile, tinted per colour
const grainCache = new Map();
function grain(c, col) {
  let p = grainCache.get(col);
  if (!p) {
    const t = document.createElement("canvas"); t.width = t.height = 48;
    const x = t.getContext("2d"), img = x.createImageData(48, 48), n = parseInt((col || "#000000").slice(1), 16);
    const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 90 + Math.random() * 165; }
    x.putImageData(img, 0, 0);
    p = c.createPattern(t, "repeat"); grainCache.set(col, p);
  }
  return p;
}
function roundRectPath(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const graphTheme = dark => dark
  ? { bg: "#1B1D23", grid: "rgba(255,255,255,.13)", gridMinor: "rgba(255,255,255,.06)", axis: "rgba(255,255,255,.55)", label: "#9AA0B2", frame: "rgba(255,255,255,.16)" }
  : { bg: "#FFFFFF", grid: "rgba(30,40,70,.14)", gridMinor: "rgba(30,40,70,.07)", axis: "rgba(20,24,35,.6)", label: "#6B7185", frame: "rgba(20,24,35,.16)" };
function ensureGraph(it) {
  const key = (it._v || 0) + "|" + S.mathVer;
  if (it._cv === key) return;
  for (const row of it.rows) row._c = MX.ready() ? MX.compileRow(row.src, S.mathScope) : { type: "empty" };
  it.params = it.params || {};
  for (const row of it.rows) for (const p of (row._c && row._c.params) || []) if (!(p in it.params)) it.params[p] = 1;
  it._cv = key;
}
function drawItem(c, it, adapt, lightUnder, alpha = 1, scale = 1) {
  c.globalAlpha = alpha;
  if (it.t === "mx") {
    const L = mathLayout(it);
    c.fillStyle = adapt ? "rgba(138,152,255,.5)" : "rgba(58,78,240,.35)";
    c.fillRect(-10, 2, 2.5, Math.max(4, L.h - 4));
    c.textBaseline = "middle";
    L.rows.forEach((row, i) => {
      const y = i * L.lh + L.lh * 0.5;
      c.font = `400 ${it.size}px ${MATH_FONT}`; c.fillStyle = ink(it.col, adapt); c.fillText(row.expr, 0, y);
      const r = row.r; if (!r.show) return;
      c.font = r.cls === "note" ? `italic 400 ${it.size * 0.6}px ${FONT}` : `500 ${it.size * 0.86}px ${MATH_FONT}`;
      c.fillStyle = r.cls === "ok" ? "#1E9A62" : r.cls === "bad" ? "#D63A40" : r.cls === "err" ? "#E07B00" : r.cls === "note" ? (adapt ? "#8F95A6" : "#8A90A2") : (adapt ? "#93A6FF" : "#2F55E8");
      c.fillText(r.show, row.ew + it.size * 0.75, y);
    });
    if (L.steps && L.steps.length) {
      const accent = adapt ? "#93A6FF" : "#2F55E8", muted = adapt ? "#8F95A6" : "#7A8093";
      c.fillStyle = adapt ? "rgba(138,152,255,.22)" : "rgba(58,78,240,.14)";
      c.fillRect(0, L.stepTop, 2, Math.max(4, L.h - L.stepTop - it.size * 0.3));
      for (const st of L.steps) {
        c.font = st.font;
        c.fillStyle = st.t === "head" ? accent : st.t === "title" ? ink(it.col, adapt) : st.t === "text" ? muted : st.t === "rule" ? (adapt ? "#A9B5FF" : "#4F63E6") : st.t === "final" ? accent : ink(it.col, adapt);
        c.fillText(st.text, st.x, st.y);
      }
    }
    c.globalAlpha = 1; return;
  }
  if (it.t === "gr") {
    ensureGraph(it);
    const theme = graphTheme(adapt), maxK = 4096 / Math.max(it.w, it.h);
    const k = Math.min(maxK, Math.max(0.25, Math.pow(2, Math.round(Math.log2(Math.max(scale, 0.01))))));
    const key = (it._v || 0) + "|" + S.mathVer + "|" + k + "|" + theme.bg;
    if (scale > maxK * 1.05) {
      // zoomed in further than a cached picture can hold --> draw the graph straight onto the page
      c.save(); c.beginPath(); roundRectPath(c, 0, 0, it.w, it.h, 14); c.clip();
      try { MX.drawGraph(c, it, S.mathScope, it.w, it.h, scale, theme); } catch (e) { console.warn(e); }
      c.restore();
    } else if (!it._gc || it._gc.key !== key) {
      const gcv = (it._gc && it._gc.canvas) || document.createElement("canvas");
      gcv.width = Math.max(1, Math.round(it.w * k)); gcv.height = Math.max(1, Math.round(it.h * k));
      const g2 = gcv.getContext("2d"); g2.setTransform(k, 0, 0, k, 0, 0);
      try { MX.drawGraph(g2, it, S.mathScope, it.w, it.h, k, theme); } catch (e) { console.warn(e); }
      it._gc = { key, canvas: gcv };
    }
    if (scale <= maxK * 1.05) { c.save(); c.beginPath(); roundRectPath(c, 0, 0, it.w, it.h, 14); c.clip(); c.drawImage(it._gc.canvas, 0, 0, it.w, it.h); c.restore(); }
    c.beginPath(); roundRectPath(c, 0, 0, it.w, it.h, 14); c.lineWidth = Math.max(0.6, 1.2 * DPR / Math.max(scale, 0.01)); c.strokeStyle = theme.frame; c.stroke();
    if (graphEd && graphEd.it === it) { c.lineWidth = 2.5 * DPR / Math.max(scale, 0.01); c.strokeStyle = "#3A4EF0"; c.stroke(); }
    c.globalAlpha = 1; return;
  }
  if (it.t === "cc") { CIR.draw(c, it, ink(it.col, adapt)); c.globalAlpha = 1; return; }
  if (it.t === "tp") {
    c.beginPath(); roundRectPath(c, 0, 0, it.w, it.h, Math.min(it.w, it.h) * 0.14);
    if (it.open) { c.setLineDash([6, 5]); c.lineWidth = 1.5; c.strokeStyle = it.col; c.globalAlpha = alpha * 0.8; c.stroke(); c.setLineDash([]); }
    else {
      c.fillStyle = it.col; c.fill(); c.save(); c.clip();
      c.strokeStyle = "rgba(255,255,255,.25)"; c.lineWidth = 6; c.beginPath();
      for (let x = -it.h; x < it.w; x += 16) { c.moveTo(x, it.h); c.lineTo(x + it.h, 0); }
      c.stroke(); c.restore();
    }
    c.globalAlpha = 1; return;
  }
  if (it.t === "nt") {
    c.save(); c.shadowColor = "rgba(15,20,30,.18)"; c.shadowBlur = 10 * DPR; c.shadowOffsetY = 3 * DPR;
    c.fillStyle = it.col; c.fillRect(0, 0, it.w, it.h); c.restore();
    const f = Math.min(it.w, it.h) * 0.13;
    c.fillStyle = "rgba(0,0,0,.07)"; c.beginPath(); c.moveTo(it.w - f, it.h); c.lineTo(it.w, it.h - f); c.lineTo(it.w - f, it.h - f); c.closePath(); c.fill();
    if (it.text && !(editing && editing.note === it)) {
      c.fillStyle = "#26272B"; c.font = `500 ${NOTE_FS}px ${FONT}`; c.textBaseline = "top";
      const lines = wrapText(it, it.w - 28, NOTE_FS);
      for (let i = 0; i < lines.length; i++) { const y = 14 + i * NOTE_FS * 1.35; if (y + NOTE_FS > it.h - 8) break; c.fillText(lines[i], 14, y); }
    }
    c.globalAlpha = 1; return;
  }
  if (it.t === "s") {
    const col = ink(it.col, adapt && it.pen !== "hl" && it.pen !== "marker");
    if (it.pen === "hl") { c.globalAlpha = 0.42 * alpha; if (lightUnder) c.globalCompositeOperation = "multiply"; }
    else if (it.pen === "marker") { c.globalAlpha = 0.72 * alpha; if (lightUnder) c.globalCompositeOperation = "multiply"; }
    c.fillStyle = it.pen === "pencil" ? grain(c, col) : col;
    c.fill(pathFor(it));
    c.globalCompositeOperation = "source-over";
  } else if (it.t === "sh") {
    const col = ink(it.col, adapt), path = pathFor(it);
    if (it.fill && !G.isOpenShape(it)) { c.globalAlpha = 0.2 * alpha; c.fillStyle = col; c.fill(path); c.globalAlpha = alpha; }
    c.lineWidth = it.sw; c.lineJoin = c.lineCap = "round"; c.strokeStyle = col; c.stroke(path);
  } else if (it.t === "tx") {
    c.font = `500 ${it.size}px ${FONT}`; c.textBaseline = "top"; c.fillStyle = ink(it.col, adapt);
    const lines = it.text.split("\n");
    for (let i = 0; i < lines.length; i++) c.fillText(lines[i], 0, i * it.size * LH + it.size * 0.12);
  } else if (it.t === "im") {
    const im = getImage(it.blob);
    if (im) c.drawImage(im, 0, 0, it.w, it.h); else { c.fillStyle = "rgba(128,128,128,.15)"; c.fillRect(0, 0, it.w, it.h); }
  }
  c.globalAlpha = 1;
}
function drawTemplate(c, tpl, w, h, z) {
  if (!tpl || tpl === "blank") return;
  const lw = 1 / z, line = "#C9D3E2", dot = "#B7C2D3", red = "#F1A7A7";
  const H = (y, x0 = 0, x1 = w) => { c.moveTo(x0, y); c.lineTo(x1, y); }, V = (x, y0 = 0, y1 = h) => { c.moveTo(x, y0); c.lineTo(x, y1); };
  c.lineWidth = lw; c.strokeStyle = line; c.fillStyle = dot;
  const ruled = (step, top, x0 = 0, x1 = w, bottom = h - 24) => { if (step * z < 3) return; c.beginPath(); for (let y = top; y < bottom; y += step) H(y, x0, x1); c.stroke(); };
  if (tpl === "ruled" || tpl === "narrow") {
    ruled(tpl === "ruled" ? 26 : 20, 80);
    c.beginPath(); c.strokeStyle = red; V(64); c.stroke();
  } else if (tpl === "grid" || tpl === "graph") {
    const step = tpl === "grid" ? 20 : 14.17;
    if (step * z < 3) return;
    c.beginPath(); for (let x = step; x < w; x += step) V(x); for (let y = step; y < h; y += step) H(y); c.globalAlpha = tpl === "graph" ? 0.55 : 1; c.stroke(); c.globalAlpha = 1;
    if (tpl === "graph") { c.beginPath(); c.strokeStyle = "#A9B8D0"; for (let x = step * 5; x < w; x += step * 5) V(x); for (let y = step * 5; y < h; y += step * 5) H(y); c.stroke(); }
  } else if (tpl === "dots") {
    const step = 20; if (step * z < 4) return;
    const d = Math.max(1.4, 1.6 / z); c.beginPath();
    for (let x = step; x < w; x += step) for (let y = step; y < h; y += step) c.rect(x - d / 2, y - d / 2, d, d);
    c.fill();
  } else if (tpl === "iso") {
    const s = 20, hgt = s * Math.sqrt(3) / 2; if (s * z < 5) return;
    c.beginPath(); c.globalAlpha = 0.8;
    for (let y = 0; y < h; y += hgt) H(y);
    const t = Math.tan(Math.PI / 3);
    for (let x = -h / t; x < w + h / t; x += s) { c.moveTo(x, 0); c.lineTo(x + h / t, h); c.moveTo(x, h); c.lineTo(x + h / t, 0); }
    c.stroke(); c.globalAlpha = 1;
  } else if (tpl === "cornell") {
    const cue = Math.min(170, w * 0.28), sum = Math.min(170, h * 0.2);
    ruled(24, 96, cue, w, h - sum - 10);
    c.beginPath(); c.strokeStyle = "#8EA2C2"; c.lineWidth = 1.5 / z; V(cue, 64, h - sum); H(h - sum); H(64); c.stroke();
  } else if (tpl === "music") {
    const sp = 7, staff = sp * 4, gap = 44; if (sp * z < 2) return;
    c.beginPath(); for (let y = 70; y + staff < h - 30; y += staff + gap) for (let k = 0; k < 5; k++) H(y + k * sp, 48, w - 48); c.stroke();
  }
}
function drawBackground(c, v, fw, vb, dark, plain) {
  const vw = v.W, vh = v.H, dpr = v.dpr, cam = v.cam;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (S.mode === "doc") { c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--desk").trim() || "#E8EBF0"; c.fillRect(0, 0, vw, vh); return; }
  const tone = toneColor(); c.fillStyle = tone; c.fillRect(0, 0, vw, vh);
  const paper = S.bg.paper;
  if (plain || paper === "blank") return;
  const blueprint = S.bg.tone === "blueprint";
  const col = blueprint ? "rgba(160,200,255,.42)" : dark ? "rgba(255,255,255,.16)" : "#C5CBD6";
  c.fillStyle = col; c.strokeStyle = col;
  const base = paper === "lines" || paper === "music" ? 36 : paper === "graph" ? 24 : 32;
  const n = Math.ceil(Math.log2(18 / (base * cam.z)));
  const g = base * Math.pow(2, n), sz = g * cam.z, fade = G.clamp((sz - 18) / 14, 0, 1);
  const i0 = Math.floor(vb.x0 / g), i1 = Math.ceil(vb.x1 / g), j0 = Math.floor(vb.y0 / g), j1 = Math.ceil(vb.y1 / g);
  if ((i1 - i0) * (j1 - j0) > 40000) return;
  const even = k => ((k % 2) + 2) % 2 === 0, mod5 = k => ((k % 5) + 5) % 5 === 0;
  const hline = y => { const a = fw(vb.x0, y), b = fw(vb.x1, y); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); };
  const vline = x => { const a = fw(x, vb.y0), b = fw(x, vb.y1); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); };
  c.lineWidth = 1;
  if (paper === "dots") {
    const d = 1.7;
    for (const major of [true, false]) {
      if (!major && fade < 0.03) continue;
      c.globalAlpha = major ? 1 : fade; c.beginPath();
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        if ((even(i) && even(j)) !== major) continue;
        const [x, y] = fw(i * g, j * g); if (x < -2 || y < -2 || x > vw + 2 || y > vh + 2) continue;
        c.rect(x - d / 2, y - d / 2, d, d);
      }
      c.fill();
    }
  } else if (paper === "graph") {
    c.globalAlpha = 0.45 * Math.max(fade, 0.35); c.beginPath();
    for (let i = i0; i <= i1; i++) if (!mod5(i)) vline(i * g);
    for (let j = j0; j <= j1; j++) if (!mod5(j)) hline(j * g);
    c.stroke(); c.globalAlpha = 1; c.beginPath();
    for (let i = i0; i <= i1; i++) if (mod5(i)) vline(i * g);
    for (let j = j0; j <= j1; j++) if (mod5(j)) hline(j * g);
    c.stroke();
  } else if (paper === "iso") {
    const sp = g * Math.sqrt(3) / 2, dirs = [[1, 0], [0.5, Math.sqrt(3) / 2], [-0.5, Math.sqrt(3) / 2]];
    const corners = [[vb.x0, vb.y0], [vb.x1, vb.y0], [vb.x1, vb.y1], [vb.x0, vb.y1]], diag = Math.hypot(vb.x1 - vb.x0, vb.y1 - vb.y0);
    c.globalAlpha = 0.8; c.beginPath();
    for (const [dx, dy] of dirs) {
      const nx = -dy, ny = dx, ds = corners.map(([x, y]) => x * nx + y * ny);
      const k0 = Math.ceil(Math.min(...ds) / sp), k1 = Math.floor(Math.max(...ds) / sp);
      if (k1 - k0 > 600) continue;
      for (let k = k0; k <= k1; k++) {
        const px = nx * k * sp, py = ny * k * sp, cx = (vb.x0 + vb.x1) / 2, cy = (vb.y0 + vb.y1) / 2;
        const t0 = (cx - px) * dx + (cy - py) * dy;
        const a = fw(px + dx * (t0 - diag), py + dy * (t0 - diag)), b = fw(px + dx * (t0 + diag), py + dy * (t0 + diag));
        c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
      }
    }
    c.stroke(); c.globalAlpha = 1;
  } else if (paper === "music") {
    const sp = g / 4; c.globalAlpha = 0.85; c.beginPath();
    for (let j = Math.floor(vb.y0 / (g * 2)) - 1; j <= Math.ceil(vb.y1 / (g * 2)); j++) for (let k = 0; k < 5; k++) hline(j * g * 2 + k * sp);
    c.stroke(); c.globalAlpha = 1;
  } else {
    for (const major of [true, false]) {
      if (!major && fade < 0.03) continue;
      c.globalAlpha = (major ? 0.8 : 0.8 * fade); c.beginPath();
      if (paper === "grid") for (let i = i0; i <= i1; i++) { if (even(i) !== major) continue; vline(i * g); }
      for (let j = j0; j <= j1; j++) { if (even(j) !== major) continue; hline(j * g); }
      c.stroke();
    }
  }
  c.globalAlpha = 1;
}
let detailTimer = 0;
function scheduleDetail() {
  clearTimeout(detailTimer);
  detailTimer = setTimeout(() => { for (const d of detailWants) pdfm.requestDetail(d.blob, d.page, d.rot, d.region, d.scale); }, 220);
}

// images
const images = new Map();
function getImage(id) {
  let e = images.get(id);
  if (!e) {
    e = { img: null }; images.set(id, e);
    db.get("blobs", id).then(rec => {
      if (!rec) return;
      const url = URL.createObjectURL(new Blob([rec.data], { type: rec.type || "image/png" }));
      const im = new Image(); im.onload = () => { e.img = im; invalidate(); }; im.src = url;
    });
  }
  return e.img;
}

// ---------- overlay ----------
const laser = { trails: [] };
function renderOverlay() {
  octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, ov.width, ov.height);
  const setT = (ox, oy, u, rot) => { const k = S.cam.z * u * DPR, th = S.cam.r + rot, a = Math.cos(th) * k, b = Math.sin(th) * k; const s = w2s(ox, oy); octx.setTransform(a, b, -b, a, s.x * DPR, s.y * DPR); };
  const a = action;
  if (a && a.kind === "draw" && a.pts.length) {
    const pts = a.pred && a.pred.length ? a.pts.concat(a.pred) : a.pts;
    setT(a.frame.ox, a.frame.oy, a.frame.u, a.frame.rot);
    drawItem(octx, { t: "s", pts, w: a.w, pen: a.pen, col: a.col }, darkPaper(), false, layerAlpha(S.activeLayer));
  }
  if (a && (a.kind === "shape" || a.kind === "snapped" || a.kind === "tapebox" || a.kind === "circuit") && a.item) {
    setT(a.item.ox, a.item.oy, a.item.u, a.item.rot); invalidateShape(a.item);
    drawItem(octx, a.item, darkPaper(), S.mode === "doc" || !darkPaper());
  }
  octx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#3150F0";
  if (a && a.kind === "lasso" && a.poly.length > 4) {
    octx.beginPath();
    for (let i = 0; i < a.poly.length; i += 2) { const s = w2s(a.poly[i], a.poly[i + 1]); i ? octx.lineTo(s.x, s.y) : octx.moveTo(s.x, s.y); }
    octx.closePath(); octx.fillStyle = accent; octx.globalAlpha = 0.07; octx.fill(); octx.globalAlpha = 1;
    octx.setLineDash([5, 5]); octx.lineWidth = 1.5; octx.strokeStyle = accent; octx.stroke(); octx.setLineDash([]);
  }
  drawRuler(octx);
  if (a && a.kind === "draw" && a.protSnap && a.protDeg != null && cursor) {
    const t = a.protDeg + "°"; octx.font = `600 13px ${FONT}`; const tw = octx.measureText(t).width + 16;
    octx.fillStyle = "rgba(22,24,29,.88)"; octx.beginPath(); roundRectPath(octx, cursor.x + 14, cursor.y - 34, tw, 24, 8); octx.fill();
    octx.fillStyle = "#fff"; octx.textAlign = "left"; octx.textBaseline = "middle"; octx.fillText(t, cursor.x + 22, cursor.y - 22);
  }
  if (cursor && cursor.pen && !a && (prefs.tool === "pen" || prefs.tool === "hl")) {
    const r = Math.max(2, SIZES[prefs.tool][prefs.size[prefs.tool]] / 2);
    octx.beginPath(); octx.arc(cursor.x, cursor.y, r, 0, G.TAU); octx.fillStyle = ink(prefs.color[prefs.tool], darkPaper()); octx.globalAlpha = 0.55; octx.fill(); octx.globalAlpha = 1;
  }
  const bx = S.sel.size ? selScreenBox() : null;
  if (bx) {
    octx.setLineDash([6, 4]); octx.lineWidth = 1.5; octx.strokeStyle = accent;
    octx.strokeRect(bx.x0, bx.y0, bx.x1 - bx.x0, bx.y1 - bx.y0); octx.setLineDash([]);
    octx.fillStyle = accent; octx.globalAlpha = 0.05; octx.fillRect(bx.x0, bx.y0, bx.x1 - bx.x0, bx.y1 - bx.y0); octx.globalAlpha = 1;
    // handles --> rotate knob (top) and resize (bottom right)
    const kx = (bx.x0 + bx.x1) / 2, ky = bx.y0 - 30;
    octx.beginPath(); octx.moveTo(kx, bx.y0); octx.lineTo(kx, ky + 9); octx.stroke();
    for (const [x, y] of [[kx, ky], [bx.x1, bx.y1]]) {
      octx.beginPath(); octx.arc(x, y, 9, 0, G.TAU); octx.fillStyle = "#fff"; octx.fill(); octx.lineWidth = 2; octx.strokeStyle = accent; octx.stroke();
    }
    octx.lineWidth = 1.6; octx.beginPath(); octx.arc(kx, ky, 4, -Math.PI * 0.9, Math.PI * 0.5); octx.stroke();
    octx.beginPath(); octx.moveTo(bx.x1 - 3.5, bx.y1 - 3.5); octx.lineTo(bx.x1 + 3.5, bx.y1 + 3.5); octx.stroke();
  }
  if (cursor && (prefs.tool === "eraser" || (a && a.kind === "erase"))) {
    octx.beginPath(); octx.arc(cursor.x, cursor.y, SIZES.eraser[prefs.size.eraser], 0, G.TAU);
    octx.lineWidth = 1.5; octx.strokeStyle = accent; octx.globalAlpha = 0.85; octx.stroke(); octx.globalAlpha = 1;
  }
  // laser trails fade out over about 0.9s
  if (flash) {
    const t = (flash.until - performance.now()) / 1800;
    if (t <= 0) flash = null;
    else {
      const p0 = w2s(flash.box.x0, flash.box.y0), p1 = w2s(flash.box.x1, flash.box.y1), pad = 10;
      octx.setTransform(DPR, 0, 0, DPR, 0, 0); octx.globalAlpha = Math.min(1, t * 2);
      octx.lineWidth = 3; octx.strokeStyle = "#F2B84B"; octx.fillStyle = "rgba(242,184,75,.16)";
      octx.beginPath(); roundRectPath(octx, Math.min(p0.x, p1.x) - pad, Math.min(p0.y, p1.y) - pad, Math.abs(p1.x - p0.x) + pad * 2, Math.abs(p1.y - p0.y) + pad * 2, 12); octx.fill(); octx.stroke();
      octx.globalAlpha = 1; invalidateOverlay();
    }
  }
  if (laser.trails.length) {
    const now = performance.now();
    laser.trails = laser.trails.filter(t => t.live || (t.pts.length && now - t.pts[t.pts.length - 1].t < 900));
    for (const t of laser.trails) {
      t.pts = t.pts.filter(p => now - p.t < 900);
      octx.lineCap = octx.lineJoin = "round";
      for (let i = 1; i < t.pts.length; i++) {
        const p0 = w2s(t.pts[i - 1].x, t.pts[i - 1].y), p1 = w2s(t.pts[i].x, t.pts[i].y), age = (now - t.pts[i].t) / 900;
        octx.globalAlpha = Math.max(0, 1 - age);
        octx.strokeStyle = "rgba(255,59,48,.35)"; octx.lineWidth = 10; octx.beginPath(); octx.moveTo(p0.x, p0.y); octx.lineTo(p1.x, p1.y); octx.stroke();
        octx.strokeStyle = "#FF3B30"; octx.lineWidth = 3.5; octx.stroke();
      }
      const last = t.pts[t.pts.length - 1];
      if (t.live && last) { const s = w2s(last.x, last.y); octx.globalAlpha = 1; octx.fillStyle = "#FF3B30"; octx.beginPath(); octx.arc(s.x, s.y, 5, 0, G.TAU); octx.fill(); }
    }
    octx.globalAlpha = 1;
  }
}
function selScreenBox() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const id of S.sel) {
    const it = S.map.get(id); if (!it) continue;
    for (const p of G.corners(it, measure)) { const s = w2s(p.x, p.y); x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x); y1 = Math.max(y1, s.y); }
  }
  if (x0 === Infinity) return null;
  const pad = 6; return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

// ---------- history ----------
const SNAP_KEYS = ["ox", "oy", "u", "rot", "col", "fill", "text", "size", "sw", "pg", "_pgx", "_pgy", "z", "ly", "lines", "tex", "fmt", "rowFmt", "cSteps", "value", "valText", "result", "check", "rows", "params", "view", "view3", "open", "w", "h"];
function cleanData(v) {
  if (Array.isArray(v)) return v.map(cleanData);
  if (v && typeof v === "object" && !ArrayBuffer.isView(v)) { const o = {}; for (const k in v) if (k[0] !== "_") o[k] = cleanData(v[k]); return o; }
  return v;
}
function snap(it) { const o = {}; for (const k of SNAP_KEYS) if (k in it) o[k] = cleanData(it[k]); return o; }
function restore(it, s) { Object.assign(it, cleanData(s)); invalidateShape(it); it._v = (it._v || 0) + 1; it._gc = null; it._cv = null; it._wrap = null; }
function pushOp(op) {
  op.removed = op.removed || []; op.added = op.added || [];
  op.time = Date.now(); try { op.label = describeOp(op); } catch (_) {}
  S.undo.push(op); if (S.undo.length > 250) S.undo.shift(); S.redo = [];
  markDirty(); updateUndo();
}
function applyOp(op, dir) {
  const rem = dir > 0 ? op.removed : op.added, add = dir > 0 ? op.added : op.removed;
  for (const it of rem) removeItem(it);
  for (const it of add) insertItem(it);
  if (op.pages) { S.pages = (dir > 0 ? op.pages.b : op.pages.a).slice(); layoutPages(false); refreshPagesPanel(); }
  if (op.layers) { S.layers = (dir > 0 ? op.layers.b : op.layers.a).map(l => Object.assign({}, l)); if (!S.layers.some(l => l.id === S.activeLayer)) S.activeLayer = S.layers[S.layers.length - 1].id; refreshLayersPanel(); }
  if (op.xf) for (const x of op.xf) restore(x.it, dir > 0 ? x.b : x.a);
  if (op.reorder) S.list.sort((p, q) => p.z - q.z);
  markDirty(); invalidate(); camUpdated();
}
function undo() { commitText(); const op = S.undo.pop(); if (!op) return; applyOp(op, -1); S.redo.push(op); afterHistory(); }
function redo() { commitText(); const op = S.redo.pop(); if (!op) return; applyOp(op, 1); S.undo.push(op); afterHistory(); }
function afterHistory() { for (const id of [...S.sel]) if (!S.map.has(id)) S.sel.delete(id); updateUndo(); invalidate(); }
function updateUndo() { const u = $("#eUndo"), r = $("#eRedo"); if (u) u.disabled = !S.undo.length; if (r) r.disabled = !S.redo.length; }
function addItems(items, extra = {}) { for (const it of items) { if (!it.ly || !S.layers.some(l => l.id === it.ly)) it.ly = S.activeLayer; assignPage(it); insertItem(it); } pushOp(Object.assign({ added: items }, extra)); invalidate(); }

// ---------- saving ----------
let saveTimer = 0, savingNow = null;
function mathSignature() { let s = ""; for (const it of S.list) if (it.t === "mx") s += it.id + ":" + it.lines.join("\u0001") + ":" + Math.round(it.oy) + ":" + Math.round(it.ox) + ":" + (it.check === false ? 0 : 1) + ":" + JSON.stringify([it.fmt || 0, it.rowFmt || 0]) + ";"; return s; }
function recomputeMath(force) {
  if (!MX.ready()) return;
  const sig = mathSignature();
  if (!force && sig === S.mathSig) return;
  S.mathSig = sig;
  const blocks = S.list.filter(it => it.t === "mx").sort((a, b) => (a.oy - b.oy) || (a.ox - b.ox)).map(it => ({ id: it.id, lines: it.lines, check: it.check !== false, fmt: it.fmt, rowFmt: it.rowFmt }));
  const { res, scope } = MX.evalAll(blocks);
  applyPractice(res);
  S.mathRes = res; S.mathScope = scope; S.mathVer++;
  for (const it of S.list) if (it.t === "mx") invalidateShape(it);
  invalidate();
}
function markDirty() { recomputeMath(); scheduleHw(); S.dirty = true; setSaveStatus("Editing…"); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1200); }
function serItem(it) {
  const o = {};
  for (const k in it) if (k[0] !== "_") o[k] = k === "pts" ? it[k] : cleanData(it[k]);
  if (o.pg && S.mode === "doc") { o.ox = it.ox - it._pgx; o.oy = it.oy - it._pgy; }
  return o;
}
function serPage(p) { const o = {}; for (const k in p) if (k[0] !== "_") o[k] = p[k]; return o; }
function blobsUsed() {
  const s = new Set();
  for (const it of S.list) if (it.blob) s.add(it.blob);
  for (const p of S.pages) if (p.blob) s.add(p.blob);
  for (const r of S.recs || []) s.add(r.blob);
  return [...s];
}
async function saveNow(force) {
  if (savingNow) await savingNow;
  if (!node || !S.dirty) return;
  if (!force && (action || gesture) && isOpen && document.visibilityState === "visible") { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 700); return; }
  S.dirty = false;
  const content = { id: node.id, v: 2, items: S.list.map(serItem), pages: S.pages.map(serPage), layers: S.layers.map(l => Object.assign({}, l)), bg: Object.assign({}, S.bg), marks: S.marks, hw: S.hw, recs: S.recs, pdfText: S.pdfText, blobs: blobsUsed() };
  try { node.text = textIndex(); } catch (_) {}
  savingNow = (async () => {
    try {
      await db.put("content", content);
      node.updated = Date.now(); await db.put("nodes", node);
      setSaveStatus("Saved");
    } catch (e) {
      S.dirty = true; setSaveStatus("Not saved");
      toast("Couldn't save. The iPad may be out of storage.");
    }
  })();
  await savingNow; savingNow = null;
}
function setSaveStatus(t) { const s = $("#eSave"); if (s) s.textContent = t; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && isOpen) { commitText(); saveNow(); } });
window.addEventListener("pagehide", () => { if (isOpen) saveNow(true); });

// ---------- input ----------
let action = null, gesture = null, tap = null, inertia = null, cursor = null;
const touches = new Map();
let penBusyUntil = 0, spaceDown = false, snapTimer = 0;
const fingerDraws = () => prefs.finger === "draw" || (prefs.finger === "auto" && !penSeen);
const rotateEnabled = () => prefs.rotate[S.mode === "doc" ? "doc" : "canvas"];

function pointerLocal(frame, e) { const w = s2w(e.clientX, e.clientY); return G.toLocal(frame, w.x, w.y); }
function beginTool(e, suppress) {
  const w = s2w(e.clientX, e.clientY), t = prefs.tool;
  const base = { pointerId: e.pointerId, pointerType: e.pointerType, sx: e.clientX, sy: e.clientY, t0: performance.now(), moved: false, suppress };
  const frame = { ox: w.x, oy: w.y, u: 1 / S.cam.z, rot: -S.cam.r };
  if (graphEd && S.map.has(graphEd.it.id) && G.hitItem(graphEd.it, w.x, w.y, 0, measure, pathFor)) { action = Object.assign(base, { kind: "gpan", it: graphEd.it, lx: e.clientX, ly: e.clientY }); return; }
  const al = S.layers.find(l => l.id === S.activeLayer);
  if (al && (al.hidden || al.locked) && ["pen", "hl", "shape", "text", "math", "tape", "sticky", "circuit"].includes(t)) { toast(`“${al.name}” is ${al.hidden ? "hidden" : "locked"}. Pick another layer in Layers.`); return; }
  if (t === "pen" || t === "hl") {
    const pen = t === "hl" ? "hl" : prefs.pen;
    const protSnap = nearProtCenter(e.clientX, e.clientY);
    const edge = protSnap ? 0 : rulerEdgeFor(e.clientX, e.clientY);
    action = Object.assign(base, { kind: "draw", pen, col: prefs.color[t], w: SIZES[t][prefs.size[t]], frame, protSnap, ruler: edge ? { edge, hw: SIZES[t][prefs.size[t]] / 2 } : null, pts: [], hasP: e.pointerType === "pen", last: null, raw: null, straight: (t === "hl" && prefs.hlStraight) || protSnap, still: { x: e.clientX, y: e.clientY } });
    if (protSnap) { action.frame.ox = s2w(prot.x, prot.y).x; action.frame.oy = s2w(prot.x, prot.y).y; addPoint({ clientX: prot.x, clientY: prot.y, pressure: e.pressure, pointerType: e.pointerType, timeStamp: e.timeStamp }); }
    else addPoint(e);
    armSnap(); $("#editor").classList.add("inking");
  } else if (t === "eraser") {
    action = Object.assign(base, { kind: "erase", removed: [], added: [], lw: w });
    eraseAlong(w, w);
  } else if (t === "shape") {
    action = Object.assign(base, { kind: "shape", frame, item: null });
  } else if (t === "lasso") {
    const bx = S.sel.size ? selScreenBox() : null;
    if (bx) {
      const kx = (bx.x0 + bx.x1) / 2, ky = bx.y0 - 30, near = (x, y) => Math.hypot(e.clientX - x, e.clientY - y) < 22;
      const items = [...S.sel].map(id => S.map.get(id)).filter(Boolean), snaps = items.map(snap);
      if (near(kx, ky)) {
        const c = s2w((bx.x0 + bx.x1) / 2, (bx.y0 + bx.y1) / 2), cs = w2s(c.x, c.y);
        action = Object.assign(base, { kind: "rotate", items, snaps, pivot: c, pivotS: cs, a0: Math.atan2(e.clientY - cs.y, e.clientX - cs.x) });
        invalidate(); return;
      }
      if (near(bx.x1, bx.y1)) {
        const ps = { x: bx.x0, y: bx.y0 };
        action = Object.assign(base, { kind: "scale", items, snaps, pivot: s2w(ps.x, ps.y), pivotS: ps, d0: Math.max(Math.hypot(e.clientX - ps.x, e.clientY - ps.y), 1) });
        invalidate(); return;
      }
      if (e.clientX > bx.x0 && e.clientX < bx.x1 && e.clientY > bx.y0 && e.clientY < bx.y1) {
        action = Object.assign(base, { kind: "move", items, snaps, start: w });
        invalidate(); return;
      }
    }
    S.sel.clear(); action = Object.assign(base, { kind: "lasso", poly: [w.x, w.y] });
  } else if (t === "text") {
    action = Object.assign(base, { kind: "text" });
  } else if (t === "laser") {
    const trail = { pts: [{ x: w.x, y: w.y, t: performance.now() }], live: true };
    laser.trails.push(trail); action = Object.assign(base, { kind: "laser", trail });
  } else if (t === "math") {
    action = Object.assign(base, { kind: "mathtap" });
  } else if (t === "tape") {
    const hit = tapeAt(w.x, w.y);
    if (hit) { toggleTape(hit); return; }
    action = Object.assign(base, { kind: "tapebox", frame, item: null });
  } else if (t === "sticky") {
    action = Object.assign(base, { kind: "stickytap" });
  } else if (t === "picker") {
    pickColorAt(e.clientX, e.clientY); return;
  } else if (t === "circuit") {
    const sp = snapConn(w.x, w.y); if (sp) { frame.ox = sp.x; frame.oy = sp.y; }
    action = Object.assign(base, { kind: "circuit", frame, item: null });
  }
  invalidate();
}
function addPoint(ev) {
  const a = action, now = ev.timeStamp || performance.now();
  let sx = ev.clientX, sy = ev.clientY;
  if (a.protSnap && a.pts.length) { const q = protProject(sx, sy); sx = q.x; sy = q.y; a.protDeg = q.deg; }
  if (a.ruler) { const q = projectToRuler(sx, sy, a.ruler.edge, a.ruler.hw); sx = q.x; sy = q.y; }
  const wpt = s2w(sx, sy), l = G.toLocal(a.frame, wpt.x, wpt.y);
  let p;
  if (a.hasP) p = ev.pressure > 0 ? ev.pressure : 0.35;
  else {
    // no pressure (mouse/finger) --> thinner when moving fast, kind of like a real nib
    const v = a.raw ? Math.hypot(l.x - a.raw.x, l.y - a.raw.y) / Math.max(1, now - a.raw.t) : 0;
    p = G.clamp(0.72 - v * 0.14, 0.3, 0.72);
  }
  if (a.straight) {
    if (!a.pts.length) a.pts.push(l.x, l.y, p);
    a.pts.length = 3; a.pts.push(l.x, l.y, p); a.raw = { x: l.x, y: l.y, t: now }; return;
  }
  if (a.raw) {
    const dx = l.x - a.raw.x, dy = l.y - a.raw.y;
    if (dx * dx + dy * dy < 0.6) { a.pending = [l.x, l.y, p]; return; }
  }
  a.raw = { x: l.x, y: l.y, t: now };
  a.end = [l.x, l.y, p];
  let x = l.x, y = l.y;
  if (a.last) { const k = ev.pointerType === "pen" ? 0.7 : 0.5; x = a.last.x + (x - a.last.x) * k; y = a.last.y + (y - a.last.y) * k; }
  a.pending = null; a.pts.push(x, y, p); a.last = { x, y };
  if (a.pts.length > 3 * 6000) finishAction();
}
function armSnap() {
  clearTimeout(snapTimer);
  if (!prefs.snap || !action || action.kind !== "draw" || action.ruler || action.protSnap) return;
  const a = action;
  snapTimer = setTimeout(() => { if (action === a && a.kind === "draw") trySnap(a); }, 650);
}
function trySnap(a) {
  if (a.pts.length < 12) return;
  if (a.pen === "hl") {
    const P = a.pts, n = P.length; const x0 = P[0], y0 = P[1], x1 = P[n - 3], y1 = P[n - 2];
    if (Math.hypot(x1 - x0, y1 - y0) < 10) return;
    a.pts = [x0, y0, 0.5, x1, y1, 0.5]; a.straight = true; invalidateOverlay(); return;
  }
  const rec = G.recognize(a.pts);
  if (!rec) {
    const cr = CIR.recognize(a.pts); if (!cr) return;
    const f = a.frame;
    a.kind = "snapped"; a.item = { id: uid(), t: "cc", kind: cr.kind, pts: cr.pts, col: a.col, sw: Math.max(a.w * 0.9, 1.5), label: nextPartLabel(cr.kind), ox: f.ox, oy: f.oy, u: f.u, rot: f.rot };
    invalidateOverlay(); return;
  }
  const f = a.frame, sw = Math.max(a.w * 0.9, 1);
  const base = { id: uid(), t: "sh", col: a.col, sw, fill: false, u: f.u };
  let item;
  if (rec.kind === "line" || rec.kind === "poly") item = Object.assign(base, { kind: rec.kind, ox: f.ox, oy: f.oy, rot: f.rot, pts: rec.pts });
  else {
    const c = Math.cos(rec.ang), s = Math.sin(rec.ang);
    const lx = rec.cx + (-rec.w / 2) * c - (-rec.h / 2) * s, ly = rec.cy + (-rec.w / 2) * s + (-rec.h / 2) * c;
    const o = G.toWorldPt(f, lx, ly);
    item = Object.assign(base, { kind: rec.kind, ox: o.x, oy: o.y, rot: f.rot + rec.ang, w: rec.w, h: rec.h });
  }
  a.kind = "snapped"; a.item = item;
  if (navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
  invalidateOverlay();
}
function eraseAlong(p0, p1) {
  const a = action, rw = SIZES.eraser[prefs.size.eraser] / S.cam.z;
  const steps = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y) / (rw * 0.5)));
  let hit = false;
  for (let s = 0; s <= steps; s++) {
    const x = p0.x + (p1.x - p0.x) * s / steps, y = p0.y + (p1.y - p0.y) * s / steps;
    for (const it of S.list.slice()) {
      if (!isInk(it) || !editable(it) || (editing && editing.it === it)) continue;
      if (prefs.eraseMode === "hl" && !(it.t === "s" && it.pen === "hl")) continue;
      const bb = wbox(it); if ((bb.x1 - bb.x0) * S.cam.z < 2 && (bb.y1 - bb.y0) * S.cam.z < 2) continue; // too small to see at this zoom --> skip it
      if (!G.hitItem(it, x, y, rw, measure, pathFor)) continue;
      hit = true;
      if (prefs.eraseMode === "partial" && it.t === "s") {
        const pieces = splitStroke(it, x, y, rw);
        if (!pieces) continue;
        dropFromErase(it);
        for (const pc of pieces) { insertItem(pc); a.added.push(pc); }
      } else dropFromErase(it);
    }
  }
  if (hit) invalidate();
}
function dropFromErase(it) {
  const a = action; removeItem(it);
  const i = a.added.indexOf(it);
  if (i >= 0) a.added.splice(i, 1); else a.removed.push(it);
}
function splitStroke(it, wx, wy, rw) {
  const l = G.toLocal(it, wx, wy), r = rw / it.u + it.w * 0.5, r2 = r * r, P = it.pts, n = P.length / 3;
  const keep = new Uint8Array(n); let cut = false;
  for (let i = 0; i < n; i++) { const dx = P[i * 3] - l.x, dy = P[i * 3 + 1] - l.y; keep[i] = dx * dx + dy * dy > r2 ? 1 : 0; if (!keep[i]) cut = true; }
  if (!cut) {
    // the eraser crossed a long segment between two samples
    for (let i = 1; i < n; i++) if (G.segDist2(l.x, l.y, P[i * 3 - 3], P[i * 3 - 2], P[i * 3], P[i * 3 + 1]) <= r2) { keep[i] = 0; keep[i - 1] = 0; cut = true; }
    if (!cut) return null;
  }
  const out = []; let run = [];
  const flush = () => {
    if (run.length >= 6 || (run.length === 3 && n === 1)) {
      const pc = {}; for (const k in it) if (k[0] !== "_") pc[k] = it[k];
      pc.id = uid(); pc.pts = Float32Array.from(run); out.push(pc);
    }
    run = [];
  };
  for (let i = 0; i < n; i++) { if (keep[i]) run.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); else flush(); }
  flush();
  return out;
}
function updateShapeAction(e) {
  const a = action, l = pointerLocal(a.frame, e), f = a.frame, kind = prefs.shape;
  const base = { id: a.item ? a.item.id : uid(), t: "sh", kind, col: prefs.color.shape, sw: SIZES.shape[prefs.size.shape], fill: prefs.shapeFill && !["line", "arrow", "arrow2"].includes(kind), u: f.u, rot: f.rot };
  if (kind === "line" || kind === "arrow" || kind === "arrow2") {
    let x = l.x, y = l.y; const ang = Math.atan2(y, x), len = Math.hypot(x, y), sn = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
    if (Math.abs(ang - sn) < 0.07) { x = Math.cos(sn) * len; y = Math.sin(sn) * len; }
    a.item = Object.assign(base, { ox: f.ox, oy: f.oy, pts: [0, 0, x, y] });
  } else {
    const x0 = Math.min(0, l.x), y0 = Math.min(0, l.y);
    let w = Math.abs(l.x), h = Math.abs(l.y);
    if (Math.abs(w - h) < Math.max(w, h) * 0.06) w = h = Math.max(w, h); // gentle snap to a square/circle
    const o = G.toWorldPt(f, l.x < 0 ? -w : x0, l.y < 0 ? -h : y0);
    a.item = Object.assign(base, { ox: o.x, oy: o.y, w, h });
  }
  invalidateOverlay();
}
function moveAction(e) {
  const a = action;
  if (!a.moved && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) > 6) a.moved = true;
  switch (a.kind) {
    case "draw": {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (evs && evs.length) { for (const ce of evs) { addPoint(ce); if (action !== a) return; } } else addPoint(e);
      a.pred = [];
      if (e.getPredictedEvents && !a.straight && !a.ruler && !a.protSnap) for (const pe of e.getPredictedEvents().slice(0, 2)) { const l = pointerLocal(a.frame, pe); a.pred.push(l.x, l.y, a.pts[a.pts.length - 1] || 0.5); }
      if (Math.hypot(e.clientX - a.still.x, e.clientY - a.still.y) > 3) { a.still = { x: e.clientX, y: e.clientY }; armSnap(); }
      invalidateOverlay(); break;
    }
    case "snapped": {
      const it = a.item;
      if (it.kind === "line") { const l = G.toLocal(it, s2w(e.clientX, e.clientY).x, s2w(e.clientX, e.clientY).y); it.pts = [it.pts[0], it.pts[1], l.x, l.y]; invalidateOverlay(); }
      break;
    }
    case "erase": { const w = s2w(e.clientX, e.clientY); eraseAlong(a.lw, w); a.lw = w; break; }
    case "shape": updateShapeAction(e); break;
    case "circuit": {
      const w = s2w(e.clientX, e.clientY), sp = snapConn(w.x, w.y, a.item && a.item.id);
      const l = sp ? G.toLocal(a.frame, sp.x, sp.y) : pointerLocal(a.frame, e);
      a.item = makePart(a.frame, l.x, l.y, a.item && a.item.id, !!sp); invalidateOverlay(); break;
    }
    case "tapebox": {
      const l = pointerLocal(a.frame, e), f = a.frame, w0 = Math.abs(l.x), h0 = Math.abs(l.y);
      const o = G.toWorldPt(f, Math.min(0, l.x), Math.min(0, l.y));
      a.item = { id: a.item ? a.item.id : uid(), t: "tp", col: prefs.color.tape, w: w0, h: h0, open: false, ox: o.x, oy: o.y, u: f.u, rot: f.rot };
      invalidateOverlay(); break;
    }
    case "gpan": {
      if (MX.is3D(a.it)) { const v3 = a.it.view3 || (a.it.view3 = MX.defaultView3()); v3.az -= (e.clientX - a.lx) * 0.01; v3.el = G.clamp(v3.el + (e.clientY - a.ly) * 0.008, 0.05, 1.5); a.lx = e.clientX; a.ly = e.clientY; a.it._v = (a.it._v || 0) + 1; invalidate(); break; }
      const it = a.it, v = it.view, p0 = s2w(a.lx, a.ly), p1 = s2w(e.clientX, e.clientY), l0 = G.toLocal(it, p0.x, p0.y), l1 = G.toLocal(it, p1.x, p1.y);
      const kx = (v.xmax - v.xmin) / it.w, ky = (v.ymax - v.ymin) / it.h, dx = (l1.x - l0.x) * kx, dy = (l1.y - l0.y) * ky;
      v.xmin -= dx; v.xmax -= dx; v.ymin += dy; v.ymax += dy; it._v = (it._v || 0) + 1; a.lx = e.clientX; a.ly = e.clientY;
      invalidate(); break;
    }
    case "lasso": { const w = s2w(e.clientX, e.clientY); a.poly.push(w.x, w.y); invalidateOverlay(); break; }
    case "move": {
      const w = s2w(e.clientX, e.clientY), dx = w.x - a.start.x, dy = w.y - a.start.y;
      a.items.forEach((it, i) => { it.ox = a.snaps[i].ox + dx; it.oy = a.snaps[i].oy + dy; G.invalidateGeom(it); });
      invalidate(); break;
    }
    case "scale": {
      const k = Math.max(0.02, Math.hypot(e.clientX - a.pivotS.x, e.clientY - a.pivotS.y) / a.d0), P = a.pivot;
      a.items.forEach((it, i) => { const s = a.snaps[i]; it.ox = P.x + (s.ox - P.x) * k; it.oy = P.y + (s.oy - P.y) * k; it.u = s.u * k; G.invalidateGeom(it); });
      invalidate(); break;
    }
    case "rotate": {
      let phi = Math.atan2(e.clientY - a.pivotS.y, e.clientX - a.pivotS.x) - a.a0;
      const sn = Math.round(phi / (Math.PI / 4)) * (Math.PI / 4); if (Math.abs(phi - sn) < 0.06) phi = sn;
      const c = Math.cos(phi), s = Math.sin(phi), P = a.pivot;
      a.items.forEach((it, i) => { const q = a.snaps[i], dx = q.ox - P.x, dy = q.oy - P.y; it.ox = P.x + dx * c - dy * s; it.oy = P.y + dx * s + dy * c; it.rot = q.rot + phi; G.invalidateGeom(it); });
      invalidate(); break;
    }
    case "ruler": a.g.x = a.r0.x + e.clientX - a.sx; a.g.y = a.r0.y + e.clientY - a.sy; invalidateOverlay(); break;
    case "laser": { const w = s2w(e.clientX, e.clientY); a.trail.pts.push({ x: w.x, y: w.y, t: performance.now() }); invalidateOverlay(); break; }
  }
}
function endInking() { setTimeout(() => { if (!action || action.kind !== "draw") $("#editor").classList.remove("inking"); }, 120); }
function finishAction() {
  const a = action; if (!a) return; action = null; clearTimeout(snapTimer); endInking();
  switch (a.kind) {
    case "draw": {
      if (a.pending) a.pts.push(...a.pending);
      else if (a.end && !a.straight) { const n = a.pts.length; if (Math.hypot(a.pts[n - 3] - a.end[0], a.pts[n - 2] - a.end[1]) > 0.5) a.pts.push(...a.end); }
      if (!a.pts.length) break;
      const it = { id: uid(), t: "s", pen: a.pen, col: a.col, w: a.w, pts: Float32Array.from(a.pts), ox: a.frame.ox, oy: a.frame.oy, u: a.frame.u, rot: a.frame.rot };
      addItems([it]); break;
    }
    case "snapped": { invalidateShape(a.item); addItems([a.item]); break; }
    case "erase": if (a.removed.length || a.added.length) { for (const it of a.added) assignPage(it); pushOp({ removed: a.removed, added: a.added }); } break;
    case "shape": {
      if (!a.item) break;
      const lb = G.localBox(a.item, measure);
      if ((lb.x1 - lb.x0) < 6 && (lb.y1 - lb.y0) < 6) break;
      invalidateShape(a.item); addItems([a.item]); break;
    }
    case "lasso": {
      const P = a.poly;
      if (!a.moved || P.length < 8) { const w = s2w(a.sx, a.sy); selectAt(w.x, w.y); break; }
      for (const it of S.list) {
        if (!editable(it)) continue;
        if (it.t === "s") {
          const pts = it.pts, n = pts.length / 3, step = Math.max(1, Math.floor(n / 24)); let inside = 0, tot = 0;
          for (let i = 0; i < n; i += step) { tot++; const q = G.toWorldPt(it, pts[i * 3], pts[i * 3 + 1]); if (G.pointInPoly(q.x, q.y, P)) inside++; }
          if (inside / tot >= 0.5) S.sel.add(it.id);
        } else if (it.t === "im" || it.t === "pdf") {
          if (G.corners(it, measure).every(q => G.pointInPoly(q.x, q.y, P))) S.sel.add(it.id);
        } else { const b = wbox(it); if (G.pointInPoly((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, P)) S.sel.add(it.id); }
      }
      break;
    }
    case "move": case "scale": case "rotate": {
      const changed = a.items.some((it, i) => it.ox !== a.snaps[i].ox || it.oy !== a.snaps[i].oy || it.u !== a.snaps[i].u || it.rot !== a.snaps[i].rot);
      if (changed) {
        for (const it of a.items) assignPage(it);
        pushOp({ xf: a.items.map((it, i) => ({ it, a: a.snaps[i], b: snap(it) })) });
      } else if (a.kind === "move" && !a.moved) { const w = s2w(a.sx, a.sy); selectAt(w.x, w.y); }
      break;
    }
    case "text": if (!a.moved && !a.suppress) { const w = s2w(a.sx, a.sy); const nt = noteAt(w.x, w.y); nt ? openNote(nt) : textAt(w.x, w.y); } break;
    case "mathtap": if (!a.moved && !a.suppress) { const w = s2w(a.sx, a.sy); openMath(hitMath(w), w); } break;
    case "tapebox": if (a.item && a.item.w * a.item.u * S.cam.z > 8 && a.item.h * a.item.u * S.cam.z > 8) addItems([a.item]); break;
    case "circuit": {
      let it = a.item;
      if (!it || Math.hypot(it.pts[it.pts.length - 2], it.pts[it.pts.length - 1]) < 16) it = makePart(a.frame, (prefs.part === "ground" ? 0 : 96), (prefs.part === "ground" ? 44 : 0));
      it.label = nextPartLabel(it.kind); invalidateShape(it); addItems([it]); break;
    }
    case "stickytap": if (!a.moved && !a.suppress) { const w = s2w(a.sx, a.sy); const hit = noteAt(w.x, w.y); hit ? openNote(hit) : newNote(w); } break;
    case "gpan": scheduleGraphSave(); break;
    case "laser": a.trail.live = false; break;
  }
  invalidate();
}
function cancelAction() {
  const a = action; if (!a) return; action = null; clearTimeout(snapTimer); endInking();
  if (a.kind === "erase") { for (const it of a.added) removeItem(it); for (const it of a.removed) insertItem(it); }
  if (a.items && a.snaps) a.items.forEach((it, i) => restore(it, a.snaps[i]));
  if (a.kind === "laser") a.trail.live = false;
  invalidate();
}
function topItemAt(x, y) {
  const r = 8 / S.cam.z; let ink = null, pic = null;
  for (const it of S.list) if (editable(it) && G.hitItem(it, x, y, r, measure, pathFor)) { if (isInk(it)) ink = it; else pic = it; }
  return ink || pic;
}
function selectAt(x, y) { S.sel.clear(); const it = topItemAt(x, y); if (it) S.sel.add(it.id); invalidate(); }
function textAt(x, y) {
  let hit = null; const r = 4 / S.cam.z;
  for (const it of S.list) if (it.t === "tx" && editable(it) && G.hitItem(it, x, y, r, measure, pathFor)) hit = it;
  openText(hit, x, y);
}
function tapAt(sx, sy) {
  const w = s2w(sx, sy);
  if (replaySeekAt(w.x, w.y)) return;
  const tp = tapeAt(w.x, w.y); if (tp) { toggleTape(tp); return; }
  if (prefs.tool === "text") { const nt = noteAt(w.x, w.y); nt ? openNote(nt) : textAt(w.x, w.y); }
  else if (prefs.tool === "lasso") selectAt(w.x, w.y);
  else if (prefs.tool === "math") openMath(hitMath(w), w);
  else if (prefs.tool === "sticky") { const nt = noteAt(w.x, w.y); nt ? openNote(nt) : newNote(w); }
  else if (prefs.tool === "picker") pickColorAt(sx, sy);
  else { const m = hitMath(w); if (m && prefs.tool !== "eraser") openMath(m, w); }
}

// two finger pan / zoom / rotate
function graphAtScreen(x, y) { const w = s2w(x, y); let hit = null; for (const it of S.list) if (it.t === "gr" && editable(it) && G.hitItem(it, w.x, w.y, 0, measure, pathFor)) hit = it; return hit; }
function startGesture() {
  const [a, b] = [...touches.values()];
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const gA = graphAtScreen(a.x, a.y);
  if (gA && gA === graphAtScreen(b.x, b.y)) {
    const it = gA, mw = s2w(m.x, m.y), ml = G.toLocal(it, mw.x, mw.y);
    gesture = { graph: it, d0: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), m0: m, ml0: ml, v0: Object.assign({}, it.view), v30: Object.assign({}, it.view3 || MX.defaultView3()), samples: [] };
    if (!lsGet("dp2:graphPinchTip", false)) { lsSet("dp2:graphPinchTip", true); toast("Pinching on a graph zooms the graph. Pinch outside it to zoom the page.", 4000); }
    return;
  }
  gesture = { cam0: Object.assign({}, S.cam), d0: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), ang0: Math.atan2(b.y - a.y, b.x - a.x), w0: s2w(m.x, m.y), samples: [{ x: m.x, y: m.y, t: performance.now() }] };
}
function updateGraphGesture(g, a, b) {
  const it = g.graph, d = Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), f = g.d0 / d, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (MX.is3D(it)) {
    it.view3 = Object.assign({}, g.v30, { r: G.clamp(g.v30.r * f, 0.05, 1e6), az: g.v30.az - (m.x - g.m0.x) * 0.01, el: G.clamp(g.v30.el + (m.y - g.m0.y) * 0.008, 0.05, 1.5) });
  } else {
    const v0 = g.v0, fx = g.ml0.x / it.w, fy = 1 - g.ml0.y / it.h;
    const cx = v0.xmin + (v0.xmax - v0.xmin) * fx, cy = v0.ymin + (v0.ymax - v0.ymin) * fy;
    const w2 = (v0.xmax - v0.xmin) * f, h2 = (v0.ymax - v0.ymin) * f;
    // keeps the point under your fingers under your fingers, and follows two finger panning
    const mw = s2w(m.x, m.y), ml = G.toLocal(it, mw.x, mw.y);
    const nx = ml.x / it.w, ny = 1 - ml.y / it.h;
    const xmin = cx - nx * w2, ymin = cy - ny * h2;
    if (w2 > 1e-9 && w2 < 1e9) it.view = { xmin, xmax: xmin + w2, ymin, ymax: ymin + h2 };
  }
  it._v = (it._v || 0) + 1; invalidate();
}
function updateGesture() {
  const [a, b] = [...touches.values()], g = gesture;
  if (g.graph) { updateGraphGesture(g, a, b); return; }
  const d = Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), ang = Math.atan2(b.y - a.y, b.x - a.x), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const z = G.clamp(g.cam0.z * d / g.d0, S.mode === "doc" ? DOC_ZMIN : ZMIN, ZMAX);
  let r = g.cam0.r;
  if (rotateEnabled()) {
    r = normAngle(g.cam0.r + normAngle(ang - g.ang0));
    const q = Math.round(r / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(r - q) < 0.07) r = normAngle(q);
  }
  const c = Math.cos(r), s = Math.sin(r), dx = (m.x - W / 2) / z, dy = (m.y - H / 2) / z;
  S.cam = { z, r, cx: g.w0.x - (dx * c + dy * s), cy: g.w0.y - (-dx * s + dy * c) };
  g.samples.push({ x: m.x, y: m.y, t: performance.now() }); if (g.samples.length > 8) g.samples.shift();
  camUpdated();
}
function velocity(samples) {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const last = samples[samples.length - 1]; let first = samples[0];
  for (const s of samples) if (last.t - s.t < 90) { first = s; break; }
  const dt = Math.max(1, last.t - first.t);
  if (performance.now() - last.t > 60) return { vx: 0, vy: 0 };
  return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt };
}
function startInertia(v) {
  if (Math.hypot(v.vx, v.vy) < 0.25) return;
  inertia = { vx: v.vx, vy: v.vy, t: performance.now() };
  const step = now => {
    if (!inertia) return;
    const dt = Math.min(32, now - inertia.t); inertia.t = now;
    panScreen(inertia.vx * dt, inertia.vy * dt);
    const f = Math.pow(0.94, dt / 16); inertia.vx *= f; inertia.vy *= f;
    if (Math.hypot(inertia.vx, inertia.vy) < 0.02) inertia = null; else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function startPan(e) { action = { kind: "pan", pointerId: e.pointerId, pointerType: e.pointerType, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }] }; }

// two/three finger tap undo --> off by default once a Pencil is used (palms were triggering it), and stricter when it's on
let lastPenHover = 0, penPos = null;
const nearPen = (x, y) => !penPos || Math.hypot(x - penPos.x, y - penPos.y) < 340;
const tapUndoOn = () => prefs.tapUndo === "on" || (prefs.tapUndo !== "off" && !penSeen);
function deliberateTap(t) {
  if (performance.now() - Math.max(penBusyUntil, lastPenHover) < 1500) return false;     // Pencil was just in use --> ignore
  if (Math.max(...t.downs) - Math.min(...t.downs) > 140) return false;                  // both fingers have to land together
  if (performance.now() - t.t > 260) return false;
  for (let i = 0; i < t.pos.length; i++) for (let j = i + 1; j < t.pos.length; j++) { const d = Math.hypot(t.pos[i].x - t.pos[j].x, t.pos[i].y - t.pos[j].y); if (d < 18 || d > 260) return false; }
  return true;
}
function onDown(e) {
  if (!isOpen) return;
  // first finger of a new touch --> nothing else can be on the screen, so throw away anything left over
  // from touches whose "lift" event iPadOS never sent (that used to block panning until the file was reopened)
  if (e.pointerType === "touch" && e.isPrimary) {
    touches.clear(); gesture = null; tap = null; rulerG = null;
    if (action && action.pointerType === "touch") { if (action.kind === "draw") finishAction(); else action = null; }
  }
  // a Pencil stroke that stopped getting events a while ago is over, even if its lift got lost
  if (action && action.pointerType === "pen" && e.pointerType !== "pen" && performance.now() - (action.lastT || action.t0) > 900) finishAction();
  const hadText = !!editing || !!mathEd; if (editing) commitText(); if (mathEd) closeMath();
  closeMenu(); closePopovers(); inertia = null;
  if (e.pointerType === "pen") {
    if (!penSeen) { penSeen = true; try { localStorage.setItem("dp2:pen", "1"); } catch (_) {} }
    touches.clear(); gesture = null; tap = null;
    if (action && action.pointerType === "touch") cancelAction();
  }
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  if (e.pointerType === "touch") {
    const tnow = performance.now();
    if (action && action.pointerType === "pen") return;
    // palm rejection --> a palm is a big contact patch, or a touch right next to where the Pencil is / just was.
    // A finger somewhere else on the screen still pans, even with the Pencil in your hand
    const size = Math.max(e.width || 0, e.height || 0), recentPen = tnow < penBusyUntil || tnow - lastPenHover < 400;
    // fingertip pads are big contacts too (pinching with them used to fail), so size only counts while the Pencil is in use
    if (penSeen && (size >= 160 || (recentPen && (size >= 56 || nearPen(e.clientX, e.clientY))))) return;
    if (rulerG || (!gesture && !touches.size && guideAt(e.clientX, e.clientY))) { rulerTouchDown(e); return; }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = performance.now();
    if (touches.size === 1) tap = { t: now, n: 1, moved: false, sx: e.clientX, sy: e.clientY, downs: [now], pos: [{ x: e.clientX, y: e.clientY }] };
    else if (tap) { tap.n = Math.max(tap.n, touches.size); tap.downs.push(now); tap.pos.push({ x: e.clientX, y: e.clientY }); }
    if (touches.size === 1) { if (fingerDraws()) beginTool(e, hadText); else startPan(e); }
    else if (touches.size === 2) {
      if (action) {
        if (action.kind === "draw" && (now - action.t0 < 300 || action.pts.length < 30)) cancelAction();
        else if (["pan", "text", "lasso", "laser"].includes(action.kind)) { if (action.kind === "laser") action.trail.live = false; action = null; }
        else finishAction();
      }
      startGesture();
    }
    return;
  }
  if (e.pointerType === "mouse" && (e.button === 1 || (e.button === 0 && spaceDown))) { startPan(e); return; }
  if (e.pointerType === "mouse" && e.button === 0 && guideAt(e.clientX, e.clientY) && !nearProtCenter(e.clientX, e.clientY)) { const g = guideAt(e.clientX, e.clientY); action = { kind: "ruler", g, pointerId: e.pointerId, pointerType: "mouse", sx: e.clientX, sy: e.clientY, r0: { x: g.x, y: g.y } }; return; }
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (action) finishAction();
  beginTool(e, hadText);
}
function onMove(e) {
  if (!isOpen) return;
  if (e.pointerType === "pen") { penPos = { x: e.clientX, y: e.clientY }; if (e.buttons === 0) lastPenHover = performance.now(); }
  if (action && e.pointerId === action.pointerId) action.lastT = performance.now();
  if (e.pointerType !== "touch") { cursor = { x: e.clientX, y: e.clientY, pen: e.pointerType === "pen" && e.buttons === 0 }; if (prefs.tool === "eraser" || cursor.pen || (action && action.protSnap)) invalidateOverlay(); }
  if (rulerG && rulerG.pts.has(e.pointerId)) { rulerTouchMove(e); return; }
  if (e.pointerType === "touch" && touches.has(e.pointerId)) {
    const t = touches.get(e.pointerId); t.x = e.clientX; t.y = e.clientY;
    if (tap && Math.hypot(e.clientX - tap.sx, e.clientY - tap.sy) > 12) tap.moved = true;
    if (gesture && touches.size >= 2) { if (tap && Math.abs(Math.hypot(...[...touches.values()].slice(0, 2).reduce((a, b) => [a.x - b.x, a.y - b.y])) - gesture.d0) > 14) tap.moved = true; updateGesture(); return; }
  }
  if (action && e.pointerId === action.pointerId) {
    if (action.kind === "pan") {
      if (Math.hypot(e.clientX - action.sx, e.clientY - action.sy) > 6) action.moved = true;
      panScreen(e.clientX - action.lx, e.clientY - action.ly); action.lx = e.clientX; action.ly = e.clientY;
      action.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (action.samples.length > 8) action.samples.shift();
      return;
    }
    if (e.pointerType === "pen" && e.buttons === 0) return; // Pencil hovering --> don't draw
    moveAction(e);
  }
}
function onUp(e, cancelled) {
  if (!isOpen) return;
  if (e.pointerType === "pen") { penBusyUntil = performance.now() + 600; penPos = { x: e.clientX, y: e.clientY }; }
  if (rulerG && rulerG.pts.has(e.pointerId)) { rulerTouchUp(e); return; }
  if (e.pointerType === "touch" && touches.has(e.pointerId)) {
    touches.delete(e.pointerId);
    if (gesture && gesture.graph && touches.size < 2) { gesture = null; scheduleGraphSave(); if (graphEd) renderGraphPanel(); }
    if (gesture && touches.size < 2) {
      const v = velocity(gesture.samples); gesture = null;
      if (touches.size === 0) startInertia(v);
      else if (!fingerDraws()) { const [id, t] = [...touches.entries()][0]; action = { kind: "pan", pointerId: id, pointerType: "touch", sx: t.x, sy: t.y, lx: t.x, ly: t.y, moved: true, samples: [] }; }
    }
    if (touches.size === 0 && tap) {
      const quick = performance.now() - tap.t < 320 && !tap.moved;
      if (quick && tap.n >= 2 && tapUndoOn() && deliberateTap(tap)) {
        if (tap.n === 2) { undo(); toastSoft("Undo"); } else if (tap.n === 3) { redo(); toastSoft("Redo"); }
      }
      else if (quick && tap.n === 1 && action && action.kind === "pan") { const a = action; action = null; tap = null; tapAt(a.sx, a.sy); return; }
      tap = null;
    }
  }
  if (action && e.pointerId === action.pointerId) {
    if (action.kind === "pan") { const v = velocity(action.samples); action = null; startInertia(v); }
    else if (cancelled && action.kind === "draw" && action.pts.length < 9) cancelAction();
    else finishAction();
  }
}
let softTimer = 0;
function toastSoft(t) { const n = $("#eHint"); if (!n) return; n.textContent = t; n.classList.add("show"); clearTimeout(softTimer); softTimer = setTimeout(() => n.classList.remove("show"), 700); }

function onWheel(e) {
  if (!isOpen) return; e.preventDefault();
  const m = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
  if (graphEd) { const w = s2w(e.clientX, e.clientY), it = graphEd.it; if (G.hitItem(it, w.x, w.y, 0, measure, pathFor)) { const l = G.toLocal(it, w.x, w.y); zoomGraph(it, Math.exp(e.deltaY * m * 0.004), l.x / it.w, 1 - l.y / it.h); return; } }
  if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * m * 0.01));
  else if (e.altKey && guideAt(e.clientX, e.clientY)) { const g = guideAt(e.clientX, e.clientY); g.a = snapRulerAngle(g.a + e.deltaY * m * 0.003); invalidateOverlay(); }
  else if (e.altKey) { if (rotateEnabled()) rotateAt(e.clientX, e.clientY, e.deltaY * m * 0.003); }
  else panScreen(-e.deltaX * m, -e.deltaY * m);
}
function onKey(e) {
  if (!isOpen || document.querySelector("#modal:not([hidden])")) return;
  const typing = e.target.closest && (e.target.closest("textarea,input"));
  if (e.key === "Escape") { if (mathEd) { closeMath(); return; } if (graphEd) { closeGraphPanel(); return; } if (editing) { commitText(); return; } closePopovers(); closePagesPanel(); if (S.sel.size) { S.sel.clear(); invalidate(); } return; }
  if (typing) return;
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (mod && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === "y") { e.preventDefault(); redo(); return; }
  if (mod && k === "c" && S.sel.size) { e.preventDefault(); copySel(); return; }
  if (mod && k === "x" && S.sel.size) { e.preventDefault(); copySel(); deleteSel(); return; }
  if (mod && k === "v" && clipboard) { e.preventDefault(); paste(); return; }
  if (mod && k === "d" && S.sel.size) { e.preventDefault(); duplicateSel(); return; }
  if (mod) return;
  if (e.key === " ") { spaceDown = true; e.preventDefault(); return; }
  if ((e.key === "Delete" || e.key === "Backspace") && S.sel.size) { deleteSel(); return; }
  const map = { p: "pen", h: "hl", e: "eraser", r: "shape", s: "lasso", v: "lasso", t: "text", l: "laser", m: "math", k: "tape", n: "sticky", i: "picker" };
  if (map[k]) { setTool(map[k]); return; }
  if (k === "g") { createGraph([], W / 2, H / 2); return; }
  if (e.key === "+" || e.key === "=") zoomAt(W / 2, H / 2, 1.25);
  else if (e.key === "-") zoomAt(W / 2, H / 2, 0.8);
  else if (e.key === "0") animateCam(Object.assign({}, S.cam, { z: 1 }));
  else if (e.key === "1") fitView();
  else if (k === "[" && rotateEnabled()) rotateAt(W / 2, H / 2, -Math.PI / 12);
  else if (k === "]" && rotateEnabled()) rotateAt(W / 2, H / 2, Math.PI / 12);
}

// ---------- selection actions ----------
function selectedItems() { return [...S.sel].map(id => S.map.get(id)).filter(Boolean); }
function deleteSel() { const its = selectedItems(); if (!its.length) return; for (const it of its) removeItem(it); S.sel.clear(); pushOp({ removed: its }); invalidate(); }
function cloneItem(it) { const c = serItemPlain(it); c.id = uid(); c.z = ++S.maxZ; return c; }
function duplicateSel() {
  const d = 24 / S.cam.z, its = selectedItems().sort((a, b) => a.z - b.z).map(cloneItem);
  for (const c of its) { c.ox += d; c.oy += d; }
  if (!its.length) return;
  addItems(its); S.sel = new Set(its.map(i => i.id)); invalidate();
}
function bringFront() {
  const its = selectedItems().sort((a, b) => a.z - b.z); if (!its.length) return;
  const a = its.map(snap);
  for (const it of its) { removeItem(it); it.z = ++S.maxZ; insertItem(it); S.sel.add(it.id); }
  pushOp({ xf: its.map((it, i) => ({ it, a: a[i], b: snap(it) })), reorder: true });
  invalidate();
}
function recolorSel(col) {
  const its = selectedItems().filter(isInk); if (!its.length) return;
  const a = its.map(snap); for (const it of its) { it.col = col; invalidateShape(it); }
  pushOp({ xf: its.map((it, i) => ({ it, a: a[i], b: snap(it) })) }); invalidate();
}
function copySel() {
  const its = selectedItems().sort((a, b) => a.z - b.z); if (!its.length) return;
  clipboard = { items: its.map(serItemPlain), z: S.cam.z };
  toast(its.length === 1 ? "Copied" : `Copied ${its.length} items`); renderOptions();
}
function serItemPlain(it) { const o = {}; for (const k in it) if (k[0] !== "_") o[k] = k === "pts" ? it.pts.slice() : cleanData(it[k]); return o; }
function paste() {
  if (!clipboard) return;
  const its = clipboard.items.map(o => { const c = Object.assign({}, o); if (o.pts) c.pts = o.pts.slice(); c.id = uid(); c.z = ++S.maxZ; c.ly = S.activeLayer; return c; });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of its) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
  const k = clipboard.z / S.cam.z, c = s2w(W / 2, H / 2), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  for (const it of its) { it.ox = c.x + (it.ox - mx) * k; it.oy = c.y + (it.oy - my) * k; it.u *= k; G.invalidateGeom(it); }
  addItems(its); S.sel = new Set(its.map(i => i.id)); setTool("lasso", true); invalidate();
}
const selbarEl = () => $("#selbar");
function positionSelbar() {
  const bar = selbarEl(); if (!bar) return;
  const busy = action && ["move", "scale", "rotate", "lasso"].includes(action.kind);
  const bx = S.sel.size && !busy ? selScreenBox() : null;
  if (!bx) { bar.hidden = true; return; }
  bar.hidden = false;
  const one = S.sel.size === 1 ? S.map.get([...S.sel][0]) : null;
  const gb = bar.querySelector('[data-sel="graph"]'), eb = bar.querySelector('[data-sel="edit"]');
  if (gb) gb.hidden = !(one && one.t === "mx");
  if (eb) eb.hidden = !(one && (one.t === "mx" || one.t === "gr" || one.t === "nt"));
  const sel = selectedItems();
  const show = (tag, on) => bar.querySelectorAll(`[data-sel="${tag}"]`).forEach(b => { b.hidden = !on; });
  show("ink", sel.some(it => it.t === "s" && it.pen !== "hl"));
  show("circ", sel.some(it => it.t === "cc" && CIR.UNIT[it.kind]));
  show("logic", sel.some(it => it.t === "cc" && CIR.GATES.includes(it.kind)));
  const r = bar.getBoundingClientRect();
  let x = (bx.x0 + bx.x1) / 2 - r.width / 2, y = bx.y0 - r.height - 48;
  if (y < 120) y = bx.y1 + 18;
  bar.style.left = G.clamp(x, 8, W - r.width - 8) + "px";
  bar.style.top = G.clamp(y, 8, H - r.height - 8) + "px";
}

// ---------- text editing ----------
let editing = null;
function openText(it, wx, wy) {
  const ted = $("#ted");
  if (it) { editing = { it, ox: it.ox, oy: it.oy, u: it.u, rot: it.rot, size: it.size, col: it.col, before: it.text }; ted.value = it.text; }
  else {
    const size = SIZES.text[prefs.size.text], u = 1 / S.cam.z, rot = -S.cam.r;
    const o = G.toWorldPt({ ox: wx, oy: wy, u, rot }, 0, -size * 0.65);
    editing = { it: null, ox: o.x, oy: o.y, u, rot, size, col: prefs.color.text, before: "" }; ted.value = "";
  }
  ted.hidden = false; positionText(); ted.focus({ preventScroll: true });
  try { ted.setSelectionRange(ted.value.length, ted.value.length); } catch (_) {}
  invalidate();
}
function positionText() {
  if (!editing) return;
  if (editing.note) {
    const it = editing.note, ted = $("#ted"), s0 = w2s(it.ox, it.oy), px = NOTE_FS * it.u * S.cam.z, fs = Math.max(16, px), sc = px / fs, k = fs / NOTE_FS;
    ted.style.fontSize = fs + "px"; ted.style.color = "#26272B";
    ted.style.left = s0.x + "px"; ted.style.top = s0.y + "px";
    ted.style.transform = `rotate(${S.cam.r + it.rot}rad) scale(${sc}) translate(${14 * k}px,${12 * k}px)`;
    ted.style.width = (it.w - 28) * k + "px"; ted.style.height = (it.h - 24) * k + "px";
    return;
  }
  const ted = $("#ted"), e = editing, s = w2s(e.ox, e.oy), px = e.size * e.u * S.cam.z, fs = Math.max(16, px), sc = px / fs;
  ted.style.fontSize = fs + "px"; ted.style.color = ink(e.col, darkPaper());
  ted.style.left = s.x + "px"; ted.style.top = s.y + "px";
  ted.style.transform = `rotate(${S.cam.r + e.rot}rad) scale(${sc}) translate(-5.5px,-3.5px)`;
  mctx.font = `500 ${fs}px ${FONT}`;
  const lines = ted.value.split("\n"); let w = 0; for (const l of lines) w = Math.max(w, mctx.measureText(l).width);
  ted.style.width = Math.max(w + fs * 0.8 + 12, 80) + "px";
  ted.style.height = (lines.length * fs * LH + 8) + "px";
}
function commitText() {
  if (!editing) return;
  const e = editing, ted = $("#ted"); editing = null;
  const text = ted.value.replace(/\s+$/, "");
  ted.hidden = true; ted.blur(); ted.classList.remove("note");
  if (e.note) {
    if (text !== e.before && S.map.has(e.note.id)) { const a = snap(e.note); e.note.text = text; e.note._wrap = null; pushOp({ xf: [{ it: e.note, a, b: snap(e.note) }] }); }
    invalidate(); return;
  }
  if (e.it) {
    if (!text) { removeItem(e.it); pushOp({ removed: [e.it] }); }
    else if (text !== e.before) { const a = snap(e.it); e.it.text = text; invalidateShape(e.it); pushOp({ xf: [{ it: e.it, a, b: snap(e.it) }] }); }
  } else if (text) {
    addItems([{ id: uid(), t: "tx", text, size: e.size, col: e.col, ox: e.ox, oy: e.oy, u: e.u, rot: e.rot }]);
  }
  invalidate();
}

// ---------- inserting ----------
async function readFileBuffer(file) { return file.arrayBuffer(); }
async function insertImage() {
  const file = await pickFile("image/*"); if (!file) return;
  const buf = await readFileBuffer(file), id = db.uid("b");
  await db.put("blobs", { id, data: buf, type: file.type || "image/png", name: file.name });
  const url = URL.createObjectURL(new Blob([buf], { type: file.type }));
  const im = new Image();
  im.onload = () => {
    const maxS = Math.min(W, H) * 0.55, k = Math.min(1, maxS / Math.max(im.naturalWidth, im.naturalHeight));
    const sw = im.naturalWidth * k, sh = im.naturalHeight * k, tl = s2w(W / 2 - sw / 2, H / 2 - sh / 2);
    images.set(id, { img: im });
    const it = { id: uid(), t: "im", blob: id, w: im.naturalWidth, h: im.naturalHeight, ox: tl.x, oy: tl.y, u: k / S.cam.z, rot: -S.cam.r };
    addItems([it]); S.sel = new Set([it.id]); setTool("lasso", true);
  };
  im.onerror = () => toast("That image couldn't be opened.");
  im.src = url;
}
export async function storePdf(file) {
  const buf = await file.arrayBuffer();
  const sizes = await pdfm.inspect(buf);
  const id = db.uid("b");
  await db.put("blobs", { id, data: buf, type: "application/pdf", name: file.name });
  return { id, sizes };
}
async function insertPdf() {
  const file = await pickFile("application/pdf,.pdf"); if (!file) return;
  toast("Reading PDF…");
  let res; try { res = await storePdf(file); } catch (e) { toast("That PDF couldn't be opened."); return; }
  if (S.mode === "doc") insertPdfPages(res.id, res.sizes, currentPageIndex() + 1);
  else placePdfOnCanvas(res.id, res.sizes);
  toast(`Added ${res.sizes.length} page${res.sizes.length === 1 ? "" : "s"}`);
}
function placePdfOnCanvas(blob, sizes) {
  const n = sizes.length, cols = n <= 2 ? n : n <= 8 ? 2 : 3;
  const maxW = Math.max(...sizes.map(s => s[0]));
  const colW = Math.min(W * (cols === 1 ? 0.6 : 0.4), 520), k = colW / maxW, gap = 24;
  const frame = { ox: 0, oy: 0, u: 1 / S.cam.z, rot: -S.cam.r };
  const blockW = cols * colW + (cols - 1) * gap, tl = s2w(W / 2 - blockW / 2, Math.max(110, H * 0.18));
  frame.ox = tl.x; frame.oy = tl.y;
  const items = []; let rowY = 0, rowH = 0;
  sizes.forEach(([pw, ph], i) => {
    const col = i % cols; if (col === 0 && i) { rowY += rowH + gap; rowH = 0; }
    const lx = col * (colW + gap) + (colW - pw * k) / 2, o = G.toWorldPt(frame, lx, rowY);
    items.push({ id: uid(), t: "pdf", blob, page: i, w: pw, h: ph, ox: o.x, oy: o.y, u: frame.u * k, rot: frame.rot });
    rowH = Math.max(rowH, ph * k);
  });
  addItems(items);
}
function insertPdfPages(blob, sizes, at) {
  const a = S.pages.slice();
  const pages = sizes.map(([w, h], i) => ({ id: db.uid("p"), kind: "pdf", blob, index: i, w, h, rot: 0 }));
  S.pages.splice(at, 0, ...pages); layoutPages(false);
  pushOp({ pages: { a, b: S.pages.slice() } }); refreshPagesPanel(); camUpdated();
}
function addBlankPage(at, tpl) {
  const ref = S.pages[Math.max(0, Math.min(at - 1, S.pages.length - 1))] || { w: 595, h: 842 };
  const a = S.pages.slice();
  const p = { id: db.uid("p"), kind: "blank", w: ref.kind === "blank" ? ref.w : 595, h: ref.kind === "blank" ? ref.h : 842, rot: 0, tpl: tpl || prefs.tpl };
  if (ref.kind === "pdf" && ref.w > ref.h) { p.w = 842; p.h = 595; }
  S.pages.splice(at, 0, p); layoutPages(false);
  pushOp({ pages: { a, b: S.pages.slice() } }); refreshPagesPanel(); camUpdated();
  return p;
}
function rotatePage(i) {
  const p = S.pages[i]; if (!p) return;
  const items = S.list.filter(it => it.pg === p.id), a = items.map(snap), pagesA = S.pages.slice();
  const cy = p._y + p.h / 2, shift = (p.w - p.h) / 2;
  for (const it of items) { const dx = it.ox, dy = it.oy - cy; it.ox = -dy; it.oy = cy + dx + shift; it.rot += Math.PI / 2; it._pgx = -p.h / 2; it._pgy = p._y; G.invalidateGeom(it); }
  const np = Object.assign({}, p, { w: p.h, h: p.w, rot: ((p.rot || 0) + 90) % 360 });
  S.pages[i] = np; layoutPages(false);
  pushOp({ pages: { a: pagesA, b: S.pages.slice() }, xf: items.map((it, k) => ({ it, a: a[k], b: snap(it) })) });
  refreshPagesPanel(); invalidate();
}
async function deletePage(i) {
  const p = S.pages[i]; if (!p) return;
  if (S.pages.length === 1) { toast("A document needs at least one page."); return; }
  const ok = await confirmDialog({ title: `Delete page ${i + 1}?`, body: "Its notes go with it. You can undo this.", ok: "Delete page", danger: true });
  if (!ok) return;
  const removed = S.list.filter(it => it.pg === p.id), a = S.pages.slice();
  for (const it of removed) removeItem(it);
  S.pages.splice(i, 1); layoutPages(false);
  pushOp({ removed, pages: { a, b: S.pages.slice() } }); refreshPagesPanel(); camUpdated();
}
function goToPage(i) {
  const p = S.pages[i]; if (!p) return;
  pushView();
  animateCam({ cx: 0, cy: p._y + (H / 2 - 92) / S.cam.z, z: S.cam.z, r: S.cam.r });
}

// ---------- export ----------
const MAX_AREA = 16e6; // iPad Safari's canvas limit is about 16.7 megapixels
const Q = {
  view: { standard: 1, high: 2, max: 4 },
  whole: { standard: 2048, high: 4096, max: 8192 },
  page: { standard: 1.5, high: 3, max: 6 },
  jpg: { standard: 0.85, high: 0.92, max: 0.97 }
};
function canvasBytes(c, type, q) { return new Promise(res => c.toBlob(b => b.arrayBuffer().then(x => res(new Uint8Array(x))), type, q)); }
function canvasBlob(c, type, q) { return new Promise(res => c.toBlob(res, type, q)); }
function pageCam(p, k) { return { cam: { cx: p._x + p.w / 2, cy: p._y + p.h / 2, z: k, r: 0 }, W: p.w * k, H: p.h * k, dpr: 1 }; }
const areaK = (w, h, k) => Math.min(k, Math.sqrt(MAX_AREA / Math.max(1, w * h)));
async function rasterPage(p, k, withItems = true) {
  const c = document.createElement("canvas"); c.width = Math.round(p.w * k); c.height = Math.round(p.h * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  if (p.kind === "pdf") { try { const pc = await pdfm.renderPage(p.blob, p.index, p.rot, k); x.drawImage(pc, 0, 0, c.width, c.height); pc.width = pc.height = 0; } catch (_) {} }
  else { x.setTransform(k, 0, 0, k, 0, 0); drawTemplate(x, p.tpl, p.w, p.h, k); x.setTransform(1, 0, 0, 1, 0, 0); }
  if (withItems) {
    const layer = document.createElement("canvas"); layer.width = c.width; layer.height = c.height;
    renderScene(layer.getContext("2d"), pageCam(p, k), { transparent: true, pages: false, filter: it => it.pg === p.id });
    x.drawImage(layer, 0, 0); layer.width = layer.height = 0;
  }
  return c;
}
// Sharp PDF renders for exactly what a given view shows (pages in documents, PDF items on canvases)
async function pdfOverrides(v) {
  const { cam, W: vw, H: vh, dpr } = v, cr = Math.cos(cam.r), sr = Math.sin(cam.r), map = new Map();
  const inv = (sx, sy) => { const dx = (sx - vw / 2) / cam.z, dy = (sy - vh / 2) / cam.z; return [cam.cx + dx * cr + dy * sr, cam.cy - dx * sr + dy * cr]; };
  const cs = [inv(0, 0), inv(vw, 0), inv(vw, vh), inv(0, vh)];
  const region = (toL, w, h) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [wx, wy] of cs) { const l = toL(wx, wy); x0 = Math.min(x0, l.x); x1 = Math.max(x1, l.x); y0 = Math.min(y0, l.y); y1 = Math.max(y1, l.y); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
    return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
  };
  const job = async (key, blob, page, rot, w, h, scale, toL) => {
    const r = region(toL, w, h); if (!r) return;
    const s = Math.min(scale, 600, Math.sqrt(MAX_AREA / ((r.x1 - r.x0) * (r.y1 - r.y0))));
    try { map.set(key, { canvas: await pdfm.renderRegion(blob, page, rot, s, r), region: r }); } catch (_) {}
  };
  if (S.mode === "doc") for (const p of S.pages) await job("p:" + p.id, p.blob, p.index, p.rot, p.w, p.h, cam.z * dpr, (wx, wy) => ({ x: wx - p._x, y: wy - p._y }));
  for (const it of S.list) if (it.t === "pdf" && !(layerOf(it) || {}).hidden) await job("i:" + it.id, it.blob, it.page, 0, it.w, it.h, cam.z * it.u * dpr, (wx, wy) => G.toLocal(it, wx, wy));
  return map;
}
async function renderViewExport(q, transparent) {
  const s = areaK(W, H, Q.view[q]);
  const v = { cam: Object.assign({}, S.cam), W, H, dpr: s };
  const over = await pdfOverrides(v);
  const c = document.createElement("canvas"); c.width = Math.round(W * s); c.height = Math.round(H * s);
  renderScene(c.getContext("2d"), v, { transparent, pdfOverride: k => over.get(k) });
  return { c, w: W, h: H };
}
function contentBounds() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of S.list) { if ((layerOf(it) || {}).hidden) continue; const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}
async function renderWholeExport(q, transparent) {
  const b = contentBounds(); if (!b) return null;
  const pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.04;
  const bw = b.x1 - b.x0 + pad * 2, bh = b.y1 - b.y0 + pad * 2;
  const k = Math.min(Q.whole[q] / Math.max(bw, bh), Math.sqrt(MAX_AREA / (bw * bh)));
  const v = { cam: { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, z: k, r: 0 }, W: Math.round(bw * k), H: Math.round(bh * k), dpr: 1 };
  const over = await pdfOverrides(v);
  const c = document.createElement("canvas"); c.width = v.W; c.height = v.H;
  renderScene(c.getContext("2d"), v, { transparent, plain: true, pdfOverride: k2 => over.get(k2) });
  // PDF page size --> long side 1190pt (about A3), keeps the proportions
  const f = 1190 / Math.max(v.W, v.H);
  return { c, w: v.W * f, h: v.H * f };
}
async function imagesToPdf(list, q) { // list = [{c, w, h}] --> Blob
  const { PDFDocument } = window.PDFLib, out = await PDFDocument.create();
  for (const { c, w, h } of list) {
    const img = q === "max" ? await out.embedPng(await canvasBytes(c, "image/png")) : await out.embedJpg(await canvasBytes(c, "image/jpeg", Q.jpg[q]));
    out.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return new Blob([await out.save()], { type: "application/pdf" });
}
async function docPdf(pages, q) {
  const { PDFDocument } = window.PDFLib, out = await PDFDocument.create(), src = new Map();
  for (const p of pages) {
    const k = areaK(p.w, p.h, Q.page[q]);
    if (p.kind === "pdf" && !p.rot) {
      let s = src.get(p.blob);
      if (!s) { const rec = await db.get("blobs", p.blob); s = await PDFDocument.load(rec.data.slice(0), { ignoreEncryption: true }); src.set(p.blob, s); }
      if (s.getPage(p.index).getRotation().angle % 360 === 0) {
        // keep the original page (sharp + searchable text) and just put the notes on top
        const [cp] = await out.copyPages(s, [p.index]); out.addPage(cp);
        if (S.list.some(it => it.pg === p.id && !(layerOf(it) || {}).hidden)) {
          const layer = document.createElement("canvas"); layer.width = Math.round(p.w * k); layer.height = Math.round(p.h * k);
          renderScene(layer.getContext("2d"), pageCam(p, k), { transparent: true, pages: false, filter: it => it.pg === p.id });
          const img = await out.embedPng(await canvasBytes(layer, "image/png")); layer.width = layer.height = 0;
          const box = cp.getCropBox(); cp.drawImage(img, { x: box.x, y: box.y, width: box.width, height: box.height });
        }
        continue;
      }
    }
    const c = await rasterPage(p, k);
    const img = await out.embedJpg(await canvasBytes(c, "image/jpeg", Q.jpg[q])); c.width = c.height = 0;
    out.addPage([p.w, p.h]).drawImage(img, { x: 0, y: 0, width: p.w, height: p.h });
  }
  return new Blob([await out.save()], { type: "application/pdf" });
}
async function doExport({ fmt, scope, q, transparent }) {
  const base = safeName(node.name);
  if (fmt === "driftpad") {
    await saveNow();
    const { exportBundle } = await import("./share.js");
    return shareFiles([{ blob: await exportBundle(node.id), name: base + ".driftpad" }]);
  }
  if (fmt === "pdf" && !window.PDFLib) { toast("PDF export needs the app to have loaded once with internet."); return; }
  toast("Preparing…", 120000);
  try {
    const ext = fmt === "jpg" ? "jpg" : fmt, type = fmt === "jpg" ? "image/jpeg" : "image/png";
    const tp = transparent && fmt === "png";
    let files = [];
    if (scope === "view" || scope === "whole") {
      const r = scope === "view" ? await renderViewExport(q, tp) : await renderWholeExport(q, tp);
      if (!r) { toast("There's nothing to export yet."); return; }
      if (fmt === "pdf") files = [{ blob: await imagesToPdf([r], q), name: base + ".pdf" }];
      else {
        if (fmt === "jpg" && !tp) { /* JPG has no transparency --> the paper colour is already painted in */ }
        files = [{ blob: await canvasBlob(r.c, type, Q.jpg[q]), name: `${base}${scope === "view" ? " (view)" : ""}.${ext}` }];
      }
      r.c.width = r.c.height = 0;
    } else {
      const pages = scope === "page" ? [S.pages[Math.max(0, currentPageIndex())]] : S.pages;
      if (fmt === "pdf") files = [{ blob: await docPdf(pages, q), name: base + (scope === "page" ? ` p${currentPageIndex() + 1}` : "") + ".pdf" }];
      else for (const p of pages) {
        const c = await rasterPage(p, areaK(p.w, p.h, Q.page[q]));
        files.push({ blob: await canvasBlob(c, type, Q.jpg[q]), name: `${base} p${S.pages.indexOf(p) + 1}.${ext}` }); c.width = c.height = 0;
      }
    }
    toast(files.length > 1 ? `${files.length} files ready` : "Ready", 1200);
    await shareFiles(files);
  } catch (e) { console.error(e); toast("Export failed: " + (e && e.message ? e.message : "unknown error")); }
}
let lastExport = null;
export async function openExport() {
  if (!isOpen) return;
  commitText(); closePopovers();
  const doc = S.mode === "doc";
  const st = Object.assign({ fmt: "pdf", scope: doc ? "pages" : "whole", q: "high", transparent: false }, lastExport || {});
  if (!doc && (st.scope === "page" || st.scope === "pages")) st.scope = "whole";
  if (doc && st.scope === "whole") st.scope = "pages";
  const res = await modal((box, done) => {
    const note = el("p", { class: "export-note" });
    const fmt = segmented("exFmt", [["png", "PNG"], ["jpg", "JPG"], ["pdf", "PDF"], ["driftpad", "Driftpad"]], st.fmt, v => { st.fmt = v; sync(); });
    const scope = segmented("exScope", doc ? [["view", "What's on screen"], ["page", "This page"], ["pages", "All pages"]] : [["view", "What's on screen"], ["whole", "Whole drawing"]], st.scope, v => { st.scope = v; sync(); });
    const qual = segmented("exQ", [["standard", "Standard"], ["high", "High"], ["max", "Maximum"]], st.q, v => { st.q = v; sync(); });
    const tpBox = el("input", { type: "checkbox", id: "exTp" }); tpBox.checked = st.transparent;
    tpBox.addEventListener("change", () => { st.transparent = tpBox.checked; });
    const tp = el("label", { class: "check", for: "exTp" }, tpBox, el("span", { text: "Transparent background" }));
    const scopeWrap = el("div", {}, el("div", { class: "flabel", text: "What to export" }), scope.node);
    const qualWrap = el("div", {}, el("div", { class: "flabel", text: "Quality" }), qual.node);
    function sync() {
      const bundle = st.fmt === "driftpad";
      scopeWrap.hidden = qualWrap.hidden = bundle;
      tp.hidden = bundle || st.fmt !== "png" || doc && st.scope !== "view" || doc;
      let t = "";
      if (bundle) t = "An editable copy, PDFs and pictures included. Anyone with Driftpad can open it from New → Import Driftpad file.";
      else if (st.scope === "view") { const s = areaK(W, H, Q.view[st.q]); t = `A screenshot of what's on screen, ${Math.round(W * s)} × ${Math.round(H * s)} px.`; }
      else if (st.scope === "whole") t = `Everything on the canvas, up to ${Q.whole[st.q].toLocaleString()} px on the long side.`;
      else if (st.fmt === "pdf") t = "PDF pages stay sharp and searchable; your notes are laid on top.";
      else t = st.scope === "pages" ? `One ${st.fmt.toUpperCase()} per page (${S.pages.length} files).` : `This page as one ${st.fmt.toUpperCase()}.`;
      note.textContent = t;
    }
    sync();
    box.append(el("h2", { text: "Export & share" }),
      el("div", { class: "flabel", text: "Format" }), fmt.node, scopeWrap, qualWrap, tp, note,
      el("div", { class: "actions" },
        el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }),
        el("button", { class: "btn primary", onclick: () => done(Object.assign({}, st)), html: icon("share") + "<span>Share</span>" })));
  });
  if (!res) return;
  lastExport = res;
  doExport(res);
}
export async function shareAsBundle() { return doExport({ fmt: "driftpad" }); }

// ---------- thumbnails ----------
async function makeThumb() {
  try {
    let c;
    if (S.mode === "doc") {
      const p = S.pages[0]; if (!p) return;
      c = await rasterPage(p, Math.min(360 / p.w, 360 / p.h));
    } else {
      const TW = 480, TH = 360; c = document.createElement("canvas"); c.width = TW; c.height = TH;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const it of S.list) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
      if (x0 === Infinity) { node.thumb = null; await db.put("nodes", node); return; }
      const z = Math.min(TW / (x1 - x0), TH / (y1 - y0)) * 0.86;
      renderScene(c.getContext("2d"), { cam: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, z, r: 0 }, W: TW, H: TH, dpr: 1 }, {});
    }
    node.thumb = c.toDataURL("image/jpeg", 0.8);
    await db.put("nodes", node);
  } catch (e) { console.warn("thumbnail failed", e); }
}

// ---------- UI ----------
function buildBar() {
  const tools = $("#eTools"); tools.innerHTML = "";
  for (const [t, label, key] of TOOLS) {
    const b = iconBtn(t === "shape" ? "shapes" : t, `${label} (${key})`, { "data-tool": t });
    if (["pen", "hl", "shape", "text"].includes(t)) b.append(el("i", { class: "tdot" }));
    b.addEventListener("click", () => { if (prefs.tool === t && !["lasso", "laser"].includes(t)) { prefs.optsHidden = !prefs.optsHidden; savePrefs(); renderOptions(); } else setTool(t); });
    tools.append(b);
  }
  const more = iconBtn("grid", "More tools", { id: "eMoreBtn" });
  more.addEventListener("click", e => { e.stopPropagation(); openMoreTools(more); });
  tools.append(el("span", { class: "psep" }), more);
  $("#ePagesBtn").hidden = S.mode !== "doc";
  updateToolButtons(); placeHud();
}
function updateToolButtons() {
  document.querySelectorAll("#eTools [data-tool]").forEach(b => {
    b.setAttribute("aria-pressed", String(b.dataset.tool === prefs.tool));
    const d = b.querySelector(".tdot"); if (d) d.style.background = prefs.color[b.dataset.tool];
  });
  updateQuick();
  const more = $("#eMoreBtn");
  if (more) {
    const mt = MORE_TOOLS.find(x => x[0] === prefs.tool);
    more.innerHTML = icon(mt ? mt[2] : "grid");
    more.setAttribute("aria-pressed", String(!!mt));
    more.classList.toggle("guides-on", !mt && (ruler.on || prot.on));
  }
}
// keeps the options strip and side panels right under the toolbar, even when it wraps
function placeHud() {
  const top = $("#hudTop"); if (!top || !isOpen) return;
  const y = top.getBoundingClientRect().bottom + 8;
  const below = y + ($("#eOpts").hidden || !$("#eOpts").childElementCount ? 0 : 54);
  $("#eOpts").style.top = y + "px"; $("#ePages").style.top = below + "px"; $("#graphPanel").style.top = below + "px";
}
// Quick switch --> Apple doesn't let web apps see the Pencil's double tap, so this button does that job instead
let prevTool = null;
const QUICK = [["eraser", "Eraser"], ["hl", "Highlighter"], ["lasso", "Select"], ["last", "Previous tool"]];
const toolIcon = t => (t === "shape" ? "shapes" : t);
function quickNext() {
  const target = prefs.quick || "eraser";
  if (target === "last") return prevTool && prevTool !== prefs.tool ? prevTool : "pen";
  return prefs.tool === target ? (prevTool && prevTool !== target ? prevTool : "pen") : target;
}
function updateQuick() {
  const b = $("#eQuick"); if (!b) return;
  b.hidden = prefs.quickOn === false;
  const next = quickNext(), label = (TOOLS.concat(MORE_TOOLS).find(x => x[0] === next) || [0, next])[1];
  b.innerHTML = icon(toolIcon(next)); b.title = `Switch to ${label} (press and hold for options)`; b.setAttribute("aria-label", `Switch to ${label}`);
}
function quickMenu() {
  menu($("#eQuick"), QUICK.map(([v, label]) => ({ label: ((prefs.quick || "eraser") === v ? "✓ " : "") + "Switches to " + label.toLowerCase(), icon: v === "last" ? "undo" : toolIcon(v), action: () => { prefs.quick = v; savePrefs(); updateQuick(); } }))
    .concat(["sep", { label: "Hide this button", icon: "eyeoff", action: () => { prefs.quickOn = false; savePrefs(); updateQuick(); toast("Turn it back on in ••• → Quick switch button"); } }]));
}
function setTool(t, keepSel) {
  commitText(); if (mathEd && t !== "math") closeMath(); closeMoreTools();
  if (prefs.tool === t && !keepSel) return;
  if (prefs.tool !== t) prevTool = prefs.tool;
  prefs.tool = t; prefs.optsHidden = false; savePrefs();
  if (t !== "lasso" && !keepSel) S.sel.clear();
  updateToolButtons(); renderOptions(); invalidate();
}
function swatchRow(kind, onPick) {
  const wrap = el("div", { class: "swatches" });
  const basePal = kind === "hl" ? HLC : kind === "tape" ? TAPE_COLORS : kind === "sticky" ? NOTE_COLORS : INK;
  const palette = basePal.concat(kind === "tape" || kind === "sticky" ? [] : prefs.custom.filter(c => !basePal.includes(c)));
  const cur = prefs.color[kind];
  for (const c of palette) {
    const b = el("button", { class: "sw", "aria-label": "Colour " + c, title: c, "aria-pressed": String(cur.toLowerCase() === c.toLowerCase()) }, el("i", { style: { background: c } }));
    b.addEventListener("click", () => onPick(c)); wrap.append(b);
  }
  const add = el("button", { class: "sw add", "aria-label": "Custom colour", title: "Custom colour", html: icon("plus") });
  add.addEventListener("click", () => {
    const inp = $("#colorPick"); inp.value = /^#[0-9a-f]{6}$/i.test(cur) ? cur : "#3366ff";
    inp.oninput = null;
    inp.onchange = () => { const v = inp.value.toUpperCase(); prefs.custom = [v].concat(prefs.custom.filter(x => x !== v)).slice(0, 6); savePrefs(); onPick(v); };
    inp.click();
  });
  wrap.append(add);
  return wrap;
}
function sizeRow(kind) {
  const wrap = el("div", { class: "sizes" });
  SIZES[kind].forEach((s, i) => {
    const d = kind === "eraser" ? 6 + i * 5 : kind === "text" ? 6 + i * 2.5 : kind === "hl" ? 6 + i * 3 : 3 + i * 2.6;
    const b = el("button", { class: "sz", "aria-label": `Size ${i + 1}`, title: `Size ${i + 1}`, "aria-pressed": String(prefs.size[kind] === i) }, el("i", { style: { width: d + "px", height: d + "px" } }));
    b.addEventListener("click", () => { prefs.size[kind] = i; savePrefs(); renderOptions(); });
    wrap.append(b);
  });
  return wrap;
}
function toggleBtn(name, label, on, fn) {
  const b = iconBtn(name, label, { "aria-pressed": String(!!on) }); b.classList.add("tog");
  b.addEventListener("click", fn); return b;
}
const sep = () => el("span", { class: "osep" });
function renderOptions() {
  const box = $("#eOpts"); box.innerHTML = "";
  const t = prefs.tool;
  const pick = kind => c => { prefs.color[kind] = c; savePrefs(); renderOptions(); updateToolButtons(); if (kind === "text" && editing) { editing.col = c; positionText(); } };
  if (t === "pen") {
    box.append(presetRow(), sep(), penTypeRow(), sep(), swatchRow("pen", pick("pen")), sep(), sizeRow("pen"), sep(),
      toggleBtn("magnet", "Hold at the end of a stroke to snap it into a shape", prefs.snap, () => { prefs.snap = !prefs.snap; savePrefs(); renderOptions(); toast(prefs.snap ? "Shape snap on: hold the Pencil still at the end of a stroke" : "Shape snap off"); }));
  } else if (t === "hl") {
    box.append(presetRow(), sep(), swatchRow("hl", pick("hl")), sep(), sizeRow("hl"), sep(),
      toggleBtn("straight", "Straight lines", prefs.hlStraight, () => { prefs.hlStraight = !prefs.hlStraight; savePrefs(); renderOptions(); }));
  } else if (t === "eraser") {
    box.append(segmented("eraseMode", [["partial", "Precise"], ["stroke", "Whole stroke"], ["hl", "Highlighter only"]], prefs.eraseMode, v => { prefs.eraseMode = v; savePrefs(); }).node, sep(), sizeRow("eraser"));
  } else if (t === "shape") {
    const kinds = el("div", { class: "shapes" });
    for (const k of G.SHAPES) {
      const b = iconBtn("sh-" + k, SHAPE_LABELS[k], { "aria-pressed": String(prefs.shape === k) });
      b.addEventListener("click", () => { prefs.shape = k; savePrefs(); renderOptions(); }); kinds.append(b);
    }
    box.append(kinds, sep(), toggleBtn("fill", "Fill shapes", prefs.shapeFill, () => { prefs.shapeFill = !prefs.shapeFill; savePrefs(); renderOptions(); }), sep(), swatchRow("shape", pick("shape")), sep(), sizeRow("shape"));
  } else if (t === "text") {
    box.append(el("span", { class: "ohint", text: "Tap to type" }), sep(), swatchRow("text", pick("text")), sep(), sizeRow("text"));
  } else if (t === "lasso") {
    box.append(el("span", { class: "ohint", text: "Draw a loop to select. Tap a picture or slide to pick it up." }));
    if (clipboard) box.append(sep(), el("button", { class: "btn small", onclick: paste, html: icon("paste") + "<span>Paste</span>" }));
  } else if (t === "laser") {
    box.append(el("span", { class: "ohint", text: "Laser pointer: the trail fades on its own and isn't saved" }));
  } else if (t === "math") {
    box.append(el("span", { class: "ohint", text: "Tap to write math: it solves, checks each step and graphs" }), sep(),
      el("button", { class: "btn small", onclick: () => createGraph([], W / 2, H / 2), html: icon("graph") + "<span>New graph</span>" }), sep(), swatchRow("math", pick("math")));
  } else if (t === "tape") {
    box.append(el("span", { class: "ohint", text: "Drag to cover answers, tap to peek" }), sep(), swatchRow("tape", pick("tape")), sep(),
      el("button", { class: "btn small", onclick: () => setAllTape(true), html: icon("eye") + "<span>Lift all</span>" }),
      el("button", { class: "btn small", onclick: () => setAllTape(false), html: icon("eyeoff") + "<span>Cover all</span>" }));
  } else if (t === "sticky") {
    box.append(el("span", { class: "ohint", text: "Tap to add a note" }), sep(), swatchRow("sticky", pick("sticky")));
  } else if (t === "picker") {
    box.append(el("span", { class: "ohint", text: "Tap anything to use its colour" }));
  } else if (t === "circuit") {
    const parts = el("div", { class: "parts" });
    for (const [k, label] of CIR.PARTS) {
      const b = el("button", { class: "ib part", title: label, "aria-label": label, "aria-pressed": String(prefs.part === k) }, el("img", { src: CIR.previewSVG(k), alt: "" }));
      b.addEventListener("click", () => { prefs.part = k; savePrefs(); renderOptions(); }); parts.append(b);
    }
    box.append(parts, sep(), toggleBtn("tag", "Number parts (R1, C1…)", prefs.partLabels, () => { prefs.partLabels = !prefs.partLabels; savePrefs(); renderOptions(); }), sep(), swatchRow("circuit", pick("circuit")), sep(), sizeRow("shape"));
  }
  box.hidden = prefs.optsHidden;
  placeHud();
}
function tagSel(b, v) { b.dataset.sel = v; return b; }
function buildSelbar() {
  const bar = $("#selbar"); bar.innerHTML = "";
  const btn = (ic, label, fn, cls = "") => el("button", { class: "btn small " + cls, onclick: e => { e.stopPropagation(); fn(e); }, html: icon(ic) + `<span>${label}</span>` });
  bar.append(
    btn("palette", "Colour", e => {
      const m = menu(e.currentTarget, []); m.classList.add("swmenu"); m.innerHTML = "";
      for (const c of INK.concat(HLC.slice(0, 3), prefs.custom)) { const b = el("button", { class: "sw", "aria-label": c }, el("i", { style: { background: c } })); b.onclick = () => { recolorSel(c); closeMenu(); }; m.append(b); }
    }),
    btn("layers", "Layer", e => menu(e.currentTarget, S.layers.slice().reverse().map(l => ({ label: (selectedItems().every(it => it.ly === l.id) ? "✓ " : "") + l.name, icon: "layers", action: () => moveSelToLayer(l.id) })))),
    btn("cards", "Flashcard", () => startCard()),
    tagSel(btn("math", "To math", strokesToMath), "ink"),
    tagSel(btn("circuit", "Solve", solveDrawn), "circ"),
    tagSel(btn("edit", "Values", () => valuesDialog(circuitSel())), "circ"),
    tagSel(btn("grid", "Truth table", truthFromGates), "logic"),
    tagSel(btn("graph", "Graph", () => { const it = selectedItems()[0]; if (it && it.t === "mx") graphFromMath(it); }), "graph"),
    tagSel(btn("edit", "Edit", () => { const it = selectedItems()[0]; if (!it) return; if (it.t === "mx") { S.sel.clear(); openMath(it); } else if (it.t === "gr") openGraphPanel(it); else if (it.t === "nt") openNote(it); }), "edit"),
    btn("copy", "Duplicate", duplicateSel), btn("paste", "Copy", copySel), btn("front", "Bring to front", bringFront), btn("trash", "Delete", deleteSel, "danger"));
}
function fmtZoom(z) {
  const nf = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  if (z >= 100) return "×" + nf.format(z);
  if (z < 0.01) return "1/" + nf.format(1 / z);
  return Math.round(z * 100) + "%";
}
function updateZoomUI() {
  const z = $("#eZoom"); if (z) z.textContent = fmtZoom(S.cam.z);
  const r = $("#eRot"); if (r) { const d = Math.round(S.cam.r * 180 / Math.PI); r.hidden = d === 0; r.querySelector("span").textContent = d + "°"; }
}
function updatePageIndicator() {
  const n = $("#ePageInd"); if (!n) return;
  if (S.mode !== "doc" || !S.pages.length) { n.hidden = true; return; }
  n.hidden = false; n.textContent = `Page ${currentPageIndex() + 1} of ${S.pages.length}`;
}
function updateTitle() { $("#eTitle").textContent = node.name; }

// ---------- ruler + protractor ----------
// Straight edges in screen space --> move with one finger, twist with two
// Strokes along the ruler's edge come out straight, and strokes from the protractor's centre snap to whole degrees
const ruler = { kind: "ruler", on: false, placed: false, x: 0, y: 0, a: 0 };
const prot = { kind: "prot", on: false, placed: false, x: 0, y: 0, a: 0, R: 170 };
const RT = 78;
let rulerG = null;
function toggleRuler() {
  ruler.on = !ruler.on;
  if (ruler.on && !ruler.placed) { ruler.x = W / 2; ruler.y = H * 0.56; ruler.a = 0; ruler.placed = true; }
  if (ruler.on && !lsGet("dp2:rulerTip", false)) { lsSet("dp2:rulerTip", true); toast("Drag the ruler with one finger, twist it with two. Draw along its edge for straight lines.", 5000); }
  updateToolButtons(); invalidateOverlay();
}
function toggleProt() {
  prot.on = !prot.on;
  if (prot.on && !prot.placed) { prot.x = W / 2; prot.y = H * 0.66; prot.a = 0; prot.placed = true; }
  if (prot.on && !lsGet("dp2:protTip", false)) { lsSet("dp2:protTip", true); toast("Start a stroke at the protractor's centre to draw an exact angle.", 5000); }
  updateToolButtons(); invalidateOverlay();
}
function guideLocal(g, x, y) { const dx = x - g.x, dy = y - g.y, c = Math.cos(g.a), s = Math.sin(g.a); return { u: dx * c + dy * s, v: -dx * s + dy * c }; }
const rulerLocal = (x, y) => guideLocal(ruler, x, y);
const onRuler = (x, y) => ruler.on && Math.abs(rulerLocal(x, y).v) <= RT / 2;
function onProt(x, y) { if (!prot.on) return false; const l = guideLocal(prot, x, y); return l.v <= 8 && Math.hypot(l.u, l.v) <= prot.R + 4; }
const guideAt = (x, y) => (onProt(x, y) ? prot : onRuler(x, y) ? ruler : null);
function rulerEdgeFor(x, y) { if (!ruler.on) return 0; const v = rulerLocal(x, y).v, av = Math.abs(v); return av >= RT / 2 - 12 && av <= RT / 2 + 40 ? (v < 0 ? -1 : 1) : 0; }
function projectToRuler(x, y, edge, hw) {
  const { u } = rulerLocal(x, y), v = edge * (RT / 2 + hw + 1), c = Math.cos(ruler.a), s = Math.sin(ruler.a);
  return { x: ruler.x + u * c - v * s, y: ruler.y + u * s + v * c };
}
const nearProtCenter = (x, y) => prot.on && Math.hypot(x - prot.x, y - prot.y) < 28;
function protProject(x, y) {
  const dx = x - prot.x, dy = y - prot.y, len = Math.hypot(dx, dy);
  const deg = Math.round(-(Math.atan2(dy, dx) - prot.a) * 180 / Math.PI);
  const a2 = prot.a - deg * Math.PI / 180;
  return { x: prot.x + Math.cos(a2) * len, y: prot.y + Math.sin(a2) * len, deg: ((deg % 360) + 360) % 360 };
}
function snapRulerAngle(a) {
  const step = Math.PI / 12, q = Math.round(a / step) * step;
  return Math.abs(a - q) < 0.035 ? q : a;
}
function rulerTouchDown(e) {
  if (!rulerG) rulerG = { g: guideAt(e.clientX, e.clientY) || ruler, pts: new Map() };
  rulerG.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  rulerRebase();
}
function rulerRebase() { const g = rulerG.g; rulerG.r0 = { x: g.x, y: g.y, a: g.a }; rulerG.base = new Map([...rulerG.pts].map(([k, v]) => [k, { x: v.x, y: v.y }])); }
function rulerTouchMove(e) {
  const p = rulerG.pts.get(e.pointerId); p.x = e.clientX; p.y = e.clientY;
  const g = rulerG.g, ids = [...rulerG.pts.keys()].slice(0, 2), r0 = rulerG.r0;
  if (ids.length === 1) {
    const b = rulerG.base.get(ids[0]), c = rulerG.pts.get(ids[0]);
    g.x = r0.x + c.x - b.x; g.y = r0.y + c.y - b.y;
  } else {
    const [b1, b2] = ids.map(i => rulerG.base.get(i)), [c1, c2] = ids.map(i => rulerG.pts.get(i));
    g.x = r0.x + (c1.x + c2.x - b1.x - b2.x) / 2; g.y = r0.y + (c1.y + c2.y - b1.y - b2.y) / 2;
    g.a = snapRulerAngle(r0.a + normAngle(Math.atan2(c2.y - c1.y, c2.x - c1.x) - Math.atan2(b2.y - b1.y, b2.x - b1.x)));
  }
  invalidateOverlay();
}
function rulerTouchUp(e) { rulerG.pts.delete(e.pointerId); if (rulerG.pts.size) rulerRebase(); else rulerG = null; }
function guideStyle(c, dark) {
  c.fillStyle = dark ? "rgba(38,42,52,.8)" : "rgba(255,255,255,.8)";
  c.shadowColor = "rgba(15,20,35,.18)"; c.shadowBlur = 16; c.shadowOffsetY = 3;
}
function drawRuler(c) {
  const dark = darkScheme.matches;
  if (ruler.on) {
    const L = Math.hypot(W, H) * 1.5;
    c.save(); c.translate(ruler.x, ruler.y); c.rotate(ruler.a);
    guideStyle(c, dark); c.fillRect(-L, -RT / 2, L * 2, RT); c.shadowColor = "transparent";
    c.strokeStyle = dark ? "rgba(255,255,255,.22)" : "rgba(30,40,60,.25)"; c.lineWidth = 1;
    c.strokeRect(-L, -RT / 2 + 0.5, L * 2, RT - 1);
    c.beginPath(); c.strokeStyle = dark ? "rgba(255,255,255,.55)" : "rgba(30,40,60,.55)";
    for (let i = -Math.ceil(L / 10); i <= Math.ceil(L / 10); i++) {
      const x = i * 10, len = i % 10 === 0 ? 16 : i % 5 === 0 ? 11 : 6;
      c.moveTo(x, -RT / 2); c.lineTo(x, -RT / 2 + len); c.moveTo(x, RT / 2); c.lineTo(x, RT / 2 - len);
    }
    c.stroke();
    let deg = Math.round(((-ruler.a * 180 / Math.PI) % 180 + 180) % 180); if (deg === 180) deg = 0;
    c.fillStyle = dark ? "#ECEEF3" : "#171B26"; c.font = `600 14px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(deg + "°", 0, 0);
    c.restore();
  }
  if (prot.on) {
    const R = prot.R, ink2 = dark ? "rgba(255,255,255,.6)" : "rgba(30,40,60,.6)";
    c.save(); c.translate(prot.x, prot.y); c.rotate(prot.a);
    guideStyle(c, dark); c.beginPath(); c.moveTo(-R, 0); c.arc(0, 0, R, Math.PI, Math.PI * 2); c.closePath(); c.fill(); c.shadowColor = "transparent";
    c.strokeStyle = dark ? "rgba(255,255,255,.22)" : "rgba(30,40,60,.25)"; c.lineWidth = 1; c.stroke();
    c.beginPath(); c.arc(0, 0, R * 0.42, Math.PI, Math.PI * 2); c.stroke();
    c.beginPath(); c.strokeStyle = ink2;
    for (let d = 0; d <= 180; d++) {
      const a = -d * Math.PI / 180, len = d % 10 === 0 ? 15 : d % 5 === 0 ? 10 : 5, cs = Math.cos(a), sn = Math.sin(a);
      c.moveTo(cs * R, sn * R); c.lineTo(cs * (R - len), sn * (R - len));
    }
    c.stroke();
    c.fillStyle = dark ? "#ECEEF3" : "#171B26"; c.font = `500 10px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
    for (let d = 0; d <= 180; d += 30) { const a = -d * Math.PI / 180; c.fillText(String(d), Math.cos(a) * (R - 26), Math.sin(a) * (R - 26)); }
    c.beginPath(); c.strokeStyle = ink2; c.moveTo(-8, 0); c.lineTo(8, 0); c.moveTo(0, -8); c.lineTo(0, 2); c.stroke();
    c.beginPath(); c.arc(0, 0, 3, 0, Math.PI * 2); c.fillStyle = "#3A4EF0"; c.fill();
    c.restore();
  }
}

// ---------- layers ----------
function closeLayersPanel() { const p = $("#eLayers"); if (p) p.hidden = true; $("#eLayersBtn") && $("#eLayersBtn").setAttribute("aria-pressed", "false"); }
function toggleLayersPanel(anchor) {
  const p = $("#eLayers");
  if (!p.hidden) { closeLayersPanel(); return; }
  closePopovers(); p.hidden = false; anchor.setAttribute("aria-pressed", "true"); refreshLayersPanel();
  const r = anchor.getBoundingClientRect(), pr = p.getBoundingClientRect();
  p.style.top = (r.bottom + 10) + "px"; p.style.left = Math.max(8, Math.min(r.right - pr.width, W - pr.width - 8)) + "px";
}
function layerCount(id) { let n = 0; for (const it of S.list) if (it.ly === id) n++; return n; }
function refreshLayersPanel() {
  const p = $("#eLayers"); if (!p || p.hidden) return;
  p.innerHTML = "";
  const add = iconBtn("plus", "New layer");
  add.addEventListener("click", () => {
    const n = S.layers.length + 1, l = { id: db.uid("L"), name: "Layer " + n, opacity: 1 };
    S.layers.push(l); S.activeLayer = l.id; markDirty(); refreshLayersPanel();
  });
  p.append(el("header", { class: "lhead" }, el("h3", { text: "Layers" }), add));
  const list = el("div", { class: "llist" });
  [...S.layers].reverse().forEach(l => {
    const i = S.layers.indexOf(l), active = l.id === S.activeLayer;
    const eye = iconBtn(l.hidden ? "eyeoff" : "eye", l.hidden ? "Show layer" : "Hide layer", { class: "ib sm" + (l.hidden ? " off" : "") });
    eye.addEventListener("click", e => { e.stopPropagation(); l.hidden = !l.hidden; S.sel.clear(); markDirty(); invalidate(); refreshLayersPanel(); });
    const lock = iconBtn(l.locked ? "lock" : "unlock", l.locked ? "Unlock layer" : "Lock layer", { class: "ib sm" + (l.locked ? " on" : " dim") });
    lock.addEventListener("click", e => { e.stopPropagation(); l.locked = !l.locked; S.sel.clear(); markDirty(); invalidate(); refreshLayersPanel(); });
    const more = iconBtn("more", "Layer options", { class: "ib sm dim" });
    more.addEventListener("click", e => {
      e.stopPropagation();
      menu(more, [
        { label: "Rename", icon: "edit", action: async () => { const v = await promptDialog({ title: "Rename layer", value: l.name }); if (v) { l.name = v; markDirty(); refreshLayersPanel(); } } },
        { label: "Move up", icon: "up", disabled: i === S.layers.length - 1, action: () => { S.layers.splice(i, 1); S.layers.splice(i + 1, 0, l); markDirty(); invalidate(); refreshLayersPanel(); } },
        { label: "Move down", icon: "down", disabled: i === 0, action: () => { S.layers.splice(i, 1); S.layers.splice(i - 1, 0, l); markDirty(); invalidate(); refreshLayersPanel(); } },
        "sep",
        { label: "Delete layer", icon: "trash", danger: true, disabled: S.layers.length < 2, action: () => deleteLayer(l) }
      ], { align: "right" });
    });
    const name = el("button", { class: "lname", onclick: () => { S.activeLayer = l.id; refreshLayersPanel(); } },
      el("strong", { text: l.name }), el("small", { text: `${layerCount(l.id)} item${layerCount(l.id) === 1 ? "" : "s"}${l.locked ? " · locked" : ""}` }));
    const row = el("div", { class: "lrow" + (active ? " on" : "") + (l.hidden ? " hid" : "") }, eye, name, lock, more);
    list.append(row);
    if (active) {
      const rng = el("input", { type: "range", min: "5", max: "100", step: "1", value: String(Math.round((l.opacity == null ? 1 : l.opacity) * 100)), id: "lop-" + l.id, "aria-label": "Layer opacity" });
      const val = el("span", { class: "lval", text: rng.value + "%" });
      rng.addEventListener("input", () => { l.opacity = rng.value / 100; val.textContent = rng.value + "%"; invalidate(); });
      rng.addEventListener("change", () => markDirty());
      list.append(el("div", { class: "lop" }, el("span", { text: "Opacity" }), rng, val));
    }
  });
  p.append(list, el("p", { class: "help", text: "New strokes go on the highlighted layer. Hidden and locked layers can't be erased or selected." }));
}
async function deleteLayer(l) {
  if (S.layers.length < 2) return;
  const items = S.list.filter(it => it.ly === l.id);
  if (items.length) {
    const ok = await confirmDialog({ title: `Delete “${l.name}”?`, body: `Its ${items.length} item${items.length === 1 ? "" : "s"} go with it. You can undo this.`, ok: "Delete layer", danger: true });
    if (!ok) return;
  }
  const a = S.layers.map(x => Object.assign({}, x));
  for (const it of items) removeItem(it);
  S.layers = S.layers.filter(x => x.id !== l.id);
  if (S.activeLayer === l.id) S.activeLayer = S.layers[S.layers.length - 1].id;
  pushOp({ removed: items, layers: { a, b: S.layers.map(x => Object.assign({}, x)) } });
  invalidate(); refreshLayersPanel();
}
function moveSelToLayer(id) {
  const its = selectedItems(); if (!its.length) return;
  const a = its.map(snap); for (const it of its) it.ly = id;
  pushOp({ xf: its.map((it, i) => ({ it, a: a[i], b: snap(it) })) });
  const l = S.layers.find(x => x.id === id);
  if (l && (l.hidden || l.locked)) S.sel.clear();
  toast(`Moved to ${l ? l.name : "layer"}`, 1400); invalidate(); refreshLayersPanel();
}

// settings popover
function closePopovers() { for (const id of ["#eSettings", "#eMarks", "#eHist", "#eTimer", "#eSearch", "#eRecs"]) { const p = $(id); if (p) p.hidden = true; } closeLayersPanel(); closeMoreTools(); }
function openSettings(anchor) {
  const pop = $("#eSettings");
  if (!pop.hidden) { pop.hidden = true; return; }
  pop.innerHTML = "";
  const sec = (title, ...kids) => el("section", {}, el("h3", { text: title }), ...kids);
  if (S.mode === "canvas") {
    pop.append(sec("Paper", tileRow(PAPERS, S.bg.paper, k => paperPreview(k, darkPaper()), v => { S.bg.paper = v; prefs.paper = v; savePrefs(); markDirty(); invalidate(); })));
    const tones = el("div", { class: "tones" });
    for (const [k, label, col] of TONES) {
      const b = el("button", { class: "tone", title: label, "aria-label": label, "aria-pressed": String(S.bg.tone === k) }, el("i", { style: { background: col || "linear-gradient(135deg,#F7F8FA 50%,#16181D 50%)" } }), el("small", { text: label }));
      b.addEventListener("click", () => { tones.querySelectorAll(".tone").forEach(t => t.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); S.bg.tone = k; prefs.tone = k; savePrefs(); inkCache.clear(); markDirty(); invalidate(); });
      tones.append(b);
    }
    pop.append(sec("Colour", tones));
  } else {
    const i = Math.max(0, currentPageIndex()), p = S.pages[i];
    if (p && p.kind === "blank") pop.append(sec(`Page ${i + 1}`, tileRow(TEMPLATES, p.tpl || "blank", tplPreview, v => setPageTemplate(i, v))));
    pop.append(sec("New pages", tileRow(TEMPLATES, prefs.tpl, tplPreview, v => { prefs.tpl = v; savePrefs(); })));
  }
  const help = el("p", { class: "help" });
  const fingerHelp = () => { help.textContent = { auto: penSeen ? "Apple Pencil detected: one finger scrolls, the Pencil writes." : "One finger draws until you use Apple Pencil, then it scrolls.", draw: "One finger draws. Use two fingers to move and zoom.", pan: "One finger scrolls. Draw with Apple Pencil." }[prefs.finger]; };
  fingerHelp();
  pop.append(sec("One finger", segmented("setFinger", [["auto", "Auto"], ["draw", "Draws"], ["pan", "Scrolls"]], prefs.finger, v => { prefs.finger = v; savePrefs(); fingerHelp(); }).node, help));
  const mk = S.mode === "doc" ? "doc" : "canvas";
  pop.append(sec("Rotate with two fingers", segmented("setRot", [["on", "On"], ["off", "Off"]], prefs.rotate[mk] ? "on" : "off", v => { prefs.rotate[mk] = v === "on"; savePrefs(); if (v === "off" && S.cam.r) animateCam(Object.assign({}, S.cam, { r: 0 })); }).node));
  pop.append(sec("Two-finger tap to undo", segmented("setTapUndo", [["auto", "Auto"], ["on", "On"], ["off", "Off"]], prefs.tapUndo || "auto", v => { prefs.tapUndo = v; savePrefs(); }).node,
    el("p", { class: "help", text: "Auto turns it off once you've used Apple Pencil, so a resting palm can't undo or redo. Use the undo buttons or Undo history instead." })));
  pop.append(sec("Quick switch button", segmented("setQuick", [["on", "On"], ["off", "Off"]], prefs.quickOn === false ? "off" : "on", v => { prefs.quickOn = v === "on"; savePrefs(); updateQuick(); }).node,
    el("p", { class: "help", text: "Apple doesn't let web apps use the Pencil's double-tap, so this round button does the same job: tap it to jump to the eraser and back. Press and hold it to choose a different tool." })));
  pop.append(sec("Look", themeControls()));
  pop.append(sec("Hold to snap shapes", segmented("setSnap", [["on", "On"], ["off", "Off"]], prefs.snap ? "on" : "off", v => { prefs.snap = v === "on"; savePrefs(); renderOptions(); }).node));
  const acts = el("div", { class: "pop-actions" });
  acts.append(el("button", { class: "btn", onclick: () => { closePopovers(); openExport(); }, html: icon("share") + "<span>Export & share…</span>" }),
    el("button", { class: "btn", onclick: () => { closePopovers(); openAiSetup(); }, html: icon("math") + `<span>AI tutor: ${aiReady() ? "on" : "set up"}</span>` }),
    el("button", { class: "btn", onclick: () => { closePopovers(); studyHere(); }, html: icon("cards") + "<span>Study flashcards</span>" }),
    el("button", { class: "btn", onclick: () => { openHistory($("#eMore")); }, html: icon("history") + "<span>Undo history</span>" }),
    el("button", { class: "btn", onclick: () => { openTimer($("#eMore")); }, html: icon("timer") + "<span>Focus timer</span>" }));
  pop.append(acts);
  pop.hidden = false;
  const r = anchor.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  pop.style.top = (r.bottom + 8) + "px";
  pop.style.left = Math.max(8, Math.min(r.right - pr.width, W - pr.width - 8)) + "px";
}
function openInsertMenu(anchor) {
  const items = [
    { label: "Math block", icon: "math", action: () => { setTool("math"); openMath(null, s2w(W / 2 - 120, H / 2 - 40)); } },
    { label: "Equation from a photo", icon: "image", action: () => { setTool("math"); openMath(null, s2w(W / 2 - 120, H / 2 - 40)); if (mathEd) photoMenu($("#mpCam")); } },
    { label: "Graph", icon: "graph", action: () => createGraph([], W / 2, H / 2) },
    { label: "Sticky note", icon: "sticky", action: () => newNote(s2w(W / 2, H / 2)) },
    "sep",
    { label: "Picture", icon: "image", action: insertImage },
    { label: S.mode === "doc" ? "Pages from a PDF" : "PDF onto the canvas", icon: "pdf", action: insertPdf }
  ];
  if (S.mode === "doc") items.push({ label: "Blank page after this one", icon: "page", action: () => { const p = addBlankPage(currentPageIndex() + 1); goToPage(S.pages.indexOf(p)); } });
  if (clipboard) items.push("sep", { label: "Paste", icon: "paste", action: paste });
  menu(anchor, items, { align: "right" });
}

// pages panel (documents)
let pagesObserver = null;
function closePagesPanel() { const p = $("#ePages"); if (p) p.hidden = true; }
function openPagesPanel() { const p = $("#ePages"); p.hidden = !p.hidden; if (!p.hidden) refreshPagesPanel(); }
function refreshPagesPanel() {
  const panel = $("#ePages"); if (!panel || panel.hidden) return;
  const list = $("#ePagesList"); list.innerHTML = "";
  if (pagesObserver) pagesObserver.disconnect();
  pagesObserver = new IntersectionObserver(entries => {
    for (const en of entries) if (en.isIntersecting && !en.target.dataset.done) {
      en.target.dataset.done = "1"; const p = S.pageMap.get(en.target.dataset.id); if (!p) continue;
      rasterPage(p, 150 / p.w).then(c => { c.className = "pthumb"; en.target.replaceChildren(c); });
    }
  }, { root: list });
  const cur = currentPageIndex();
  S.pages.forEach((p, i) => {
    const holder = el("div", { class: "pthumb-holder", "data-id": p.id, style: { aspectRatio: `${p.w} / ${p.h}` } });
    const more = iconBtn("more", `Page ${i + 1} options`);
    more.addEventListener("click", e => {
      e.stopPropagation();
      menu(more, [
        { label: "Blank page after", icon: "page", action: () => { addBlankPage(i + 1); } },
        { label: "PDF pages after", icon: "pdf", action: async () => { const f = await pickFile("application/pdf,.pdf"); if (!f) return; toast("Reading PDF…"); try { const r = await storePdf(f); insertPdfPages(r.id, r.sizes, i + 1); } catch (_) { toast("That PDF couldn't be opened."); } } },
        { label: "Rotate page", icon: "rotate", action: () => rotatePage(i) },
        "sep",
        { label: "Delete page", icon: "trash", danger: true, action: () => deletePage(i) }
      ], { align: "right" });
    });
    const card = el("div", { class: "pcard" + (i === cur ? " on" : ""), role: "button", tabindex: "0", onclick: () => goToPage(i) }, holder, el("div", { class: "pcap" }, el("span", { text: String(i + 1) }), more));
    list.append(card); pagesObserver.observe(holder);
  });
}

// ---------- study tape, sticky notes, eyedropper ----------
function topOfKind(kind, x, y) { let hit = null; for (const it of S.list) if (it.t === kind && editable(it) && G.hitItem(it, x, y, 2 / S.cam.z, measure, pathFor)) hit = it; return hit; }
const tapeAt = (x, y) => topOfKind("tp", x, y);
const noteAt = (x, y) => topOfKind("nt", x, y);
function toggleTape(it) { const a = snap(it); it.open = !it.open; pushOp({ xf: [{ it, a, b: snap(it) }] }); invalidate(); }
function setAllTape(open) {
  const its = S.list.filter(it => it.t === "tp" && it.open !== open); if (!its.length) return;
  const a = its.map(snap); for (const it of its) it.open = open;
  pushOp({ xf: its.map((it, i) => ({ it, a: a[i], b: snap(it) })) }); invalidate();
  toast(open ? "All tape lifted" : "All tape down", 1200);
}
function newNote(w) {
  const u = 1 / S.cam.z, it = { id: uid(), t: "nt", col: prefs.color.sticky, text: "", w: 210, h: 180, ox: w.x - 105 * u, oy: w.y - 30 * u, u, rot: -S.cam.r };
  addItems([it]); openNote(it);
}
function openNote(it) {
  commitText();
  editing = { note: it, before: it.text };
  const ted = $("#ted"); ted.classList.add("note"); ted.value = it.text; ted.hidden = false;
  positionText(); ted.focus({ preventScroll: true }); invalidate();
}
function pickColorAt(sx, sy) {
  try {
    const d = ctx.getImageData(Math.round(sx * DPR), Math.round(sy * DPR), 1, 1).data;
    const hex = "#" + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
    prefs.custom = [hex].concat(prefs.custom.filter(x => x !== hex)).slice(0, 6);
    prefs.color.pen = hex; prefs.color.text = hex; prefs.color.shape = hex; savePrefs();
    setTool("pen"); toast(`Picked ${hex} for the pen, shapes and text`, 1600);
  } catch (_) { toast("Couldn't read that colour."); }
}

// ---------- math blocks ----------
// ---------- math panel --> Desmos style list: one typed line per row, live answers, sliders, a live graph, steps ----------
let mathEd = null, MQ = null, mathTimer = 0;
function hitMath(w) { let hit = null; for (const it of S.list) if (it.t === "mx" && editable(it) && G.hitItem(it, w.x, w.y, 8 / S.cam.z, measure, pathFor)) hit = it; return hit; }
const mqReady = () => { if (!MQ && window.MathQuill && window.jQuery) { try { MQ = window.MathQuill.getInterface(2); } catch (_) {} } return MQ; };
const usePlain = () => !!prefs.mathPlain || !mqReady();
const MQ_OPTS = handlers => ({ autoCommands: "pi theta sqrt sum int nthroot infty", autoOperatorNames: "sin cos tan sec csc cot arcsin arccos arctan sinh cosh tanh ln log exp lim solve simplify expand factor abs truth kmap logic rref det inv eig twos bin hex oct dec and xor nand nor xnor not shl shr", autoSubscriptNumerals: true, charsThatBreakOutOfSupSub: "+-=<>", supSubsRequireOperand: true, restrictMismatchedBrackets: true, handlers });
const fmtLabel = f => { const m = (MX.FORMATS.find(x => x[0] === ((f && f.mode) || "auto")) || [0, "Auto"])[1]; return ["fixed", "sig", "sci", "eng"].includes(f && f.mode) ? `${m} · ${f.digits || 4}` : m; };
function openMath(it, w) {
  if (!MX.ready()) { toast("The math engine is still loading. Try again in a moment."); return; }
  commitText(); if (mathEd) closeMath(); if (graphEd) closeGraphPanel();
  let isNew = false;
  if (!it) {
    const size = 24, u = 1 / S.cam.z;
    it = { id: uid(), t: "mx", lines: [""], size, col: prefs.color.math || INK[0], check: true, ox: w.x, oy: w.y - size * 0.75 * u, u, rot: -S.cam.r, ly: S.activeLayer };
    assignPage(it); insertItem(it); isNew = true;
  }
  mathEd = { it, isNew, before: isNew ? null : snap(it), fields: [], focus: 0, open: new Set(), g: null };
  it.tex = Array.isArray(it.tex) ? it.tex : [];
  if (it.lines[it.lines.length - 1].trim()) { it.lines.push(""); it.tex[it.lines.length - 1] = ""; } // a fresh row ready at the bottom, like Desmos
  S.sel.clear();
  $("#mathPanel").hidden = false;
  $("#mcTutor").hidden = true; $("#mtOut").innerHTML = ""; $("#mtQ").value = "";
  buildMathPanel();
  showKb(!!prefs.mathKb, true);
  layoutMathPanel(); revealMathBlock();
  focusRow(isNew ? 0 : it.lines.length - 1);
  invalidate();
}
// slides the canvas so the block isn't hidden behind the panel
function revealMathBlock() {
  if (!mathEd) return;
  const p = $("#mathPanel").getBoundingClientRect(), b = wbox(mathEd.it), tl = w2s(b.x0, b.y0);
  const want = p.right + 36; let dx = 0, dy = 0;
  if (tl.x < want) dx = want - tl.x;
  if (tl.y < p.top + 10) dy = p.top + 40 - tl.y; else if (tl.y > H - 160) dy = H - 220 - tl.y;
  if (!dx && !dy) return;
  const a = s2w(0, 0), c2 = s2w(dx, dy);
  animateCam(Object.assign({}, S.cam, { cx: S.cam.cx - (c2.x - a.x), cy: S.cam.cy - (c2.y - a.y) }), 260);
}
function layoutMathPanel() {
  const kb = $("#mathKb");
  if (!mathEd) { kb.style.left = kb.style.width = kb.style.transform = ""; return; }
  const p = $("#mathPanel"), top = $("#hudTop").getBoundingClientRect().bottom + 8;
  p.style.top = top + "px";
  // wide screen --> keyboard sits next to the panel so the list can use the full height
  const pr = p.getBoundingClientRect().right, room = W - pr - 20;
  if (room >= 560) { kb.style.left = (pr + 10 + Math.max(0, (room - 720) / 2)) + "px"; kb.style.width = Math.min(720, room) + "px"; kb.style.transform = "none"; p.style.bottom = "10px"; }
  else { kb.style.left = kb.style.width = kb.style.transform = ""; const kbH = kb.hidden ? 0 : kb.offsetHeight + 16; p.style.bottom = (10 + kbH) + "px"; }
}
const positionMathCard = layoutMathPanel;
function buildMathPanel() {
  const it = mathEd.it, list = $("#mpRows");
  list.innerHTML = ""; mathEd.fields = [];
  $("#mpFmt").textContent = "Answer: " + fmtLabel(it.fmt);
  $("#mpCheck").setAttribute("aria-pressed", String(it.check !== false));
  it.lines.forEach((_, i) => list.append(makeMathRow(i)));
  list.append(el("button", { class: "mp-addrow", text: "+ New line", onclick: () => insertMathRow(it.lines.length, "") }));
  refreshMathPanel();
}
function makeMathRow(i) {
  const it = mathEd.it;
  const gut = el("div", { class: "mp-gut" }), field = el("span", { class: "mp-field" + (usePlain() ? " plain" : "") });
  const out = el("div", { class: "mp-out" }), extra = el("div", { class: "mp-extra" });
  const del = iconBtn("close", "Delete line", { class: "ib sm dim mp-del" });
  del.addEventListener("click", () => deleteMathRow(i));
  const row = el("div", { class: "mp-row", "data-i": String(i) }, gut, el("div", { class: "mp-main" }, field, out, extra), del);
  if (usePlain()) {
    const inp = el("input", { class: "mp-plain", value: it.lines[i], spellcheck: "false", autocapitalize: "off", autocomplete: "off", autocorrect: "off", "aria-label": `Line ${i + 1}`, placeholder: i === 0 ? "Type math, e.g. ∫ x² dx or 2x + 3 = 11" : "" });
    if (prefs.mathKb) inp.setAttribute("inputmode", "none");
    inp.addEventListener("input", () => { it.lines[i] = inp.value; it.tex[i] = null; mathChanged(); });
    inp.addEventListener("focus", () => { mathEd.focus = i; kbTarget = inp; markFocus(); });
    inp.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); insertMathRow(i + 1, ""); }
      else if (e.key === "ArrowUp") { e.preventDefault(); focusRow(i - 1); }
      else if (e.key === "ArrowDown") { e.preventDefault(); focusRow(i + 1); }
      else if (e.key === "Backspace" && !inp.value && it.lines.length > 1) { e.preventDefault(); deleteMathRow(i, true); }
      else if (e.key === "Escape") { e.preventDefault(); closeMath(); }
    });
    field.append(inp);
    mathEd.fields[i] = { el: inp, plain: true, focus: () => inp.focus({ preventScroll: true }), set: t => { inp.value = t; } };
  } else {
    let mf = null;
    mf = MQ.MathField(field, MQ_OPTS({
      edit: () => { if (!mf || !mathEd) return; const L = mf.latex(); if (L === it.tex[i]) return; it.tex[i] = L; it.lines[i] = latexToText(L); mathChanged(); },
      enter: () => insertMathRow(i + 1, ""),
      upOutOf: () => focusRow(i - 1), downOutOf: () => focusRow(i + 1),
      deleteOutOf: dir => { if (dir === MQ.L && !mf.latex() && it.lines.length > 1) deleteMathRow(i, true); }
    }));
    const L = it.tex[i] != null && it.tex[i] !== "" ? it.tex[i] : it.lines[i].trim() ? textToLatex(it.lines[i], MX.CAS) : "";
    mf.latex(L); it.tex[i] = mf.latex();
    if (!it.tex[i] && L && it.lines[i].trim()) { mf.latex(textToLatex(it.lines[i], MX.CAS)); it.tex[i] = mf.latex(); } // MathQuill couldn't read that LaTeX --> rebuild it from the plain text
    const ta = field.querySelector("textarea");
    if (ta) {
      if (prefs.mathKb) ta.setAttribute("inputmode", "none");
      ta.setAttribute("aria-label", `Line ${i + 1}`);
      ta.addEventListener("focus", () => { mathEd && (mathEd.focus = i); kbTarget = { mq: mf, i }; markFocus(); });
      ta.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); closeMath(); } });
    }
    mathEd.fields[i] = { mq: mf, focus: () => mf.focus(), set: t => { mf.latex(textToLatex(t, MX.CAS)); } };
  }
  return row;
}
function markFocus() { if (!mathEd) return; $("#mpRows").querySelectorAll(".mp-row").forEach(r => r.classList.toggle("on", +r.dataset.i === mathEd.focus)); }
function focusRow(i) {
  if (!mathEd) return;
  const f = mathEd.fields[Math.max(0, Math.min(mathEd.it.lines.length - 1, i))];
  if (f) f.focus();
}
function insertMathRow(at, text) {
  const it = mathEd.it;
  it.lines.splice(at, 0, text || ""); it.tex.splice(at, 0, null);
  if (it.rowFmt) it.rowFmt = shiftKeys(it.rowFmt, at, 1);
  if (it.cSteps) it.cSteps = shiftKeys(it.cSteps, at, 1);
  mathChanged(true); buildMathPanel(); focusRow(at);
}
function deleteMathRow(i, focusPrev) {
  const it = mathEd.it;
  if (it.lines.length <= 1) { it.lines = [""]; it.tex = [""]; } else { it.lines.splice(i, 1); it.tex.splice(i, 1); if (it.rowFmt) it.rowFmt = shiftKeys(it.rowFmt, i, -1); if (it.cSteps) it.cSteps = shiftKeys(it.cSteps, i, -1); }
  mathEd.open = new Set([...mathEd.open].filter(k => k !== i).map(k => k > i ? k - 1 : k));
  mathChanged(true); buildMathPanel(); focusRow(focusPrev ? i - 1 : i);
}
function shiftKeys(o, at, d) { const out = {}; for (const k in o) { const n = +k; if (d < 0 && n === at) continue; out[n >= at ? n + d : n] = o[k]; } return out; }
function mathChanged(now) {
  if (!mathEd) return;
  invalidateShape(mathEd.it);
  clearTimeout(mathTimer);
  const run = () => { if (!mathEd) return; recomputeMath(true); refreshMathPanel(); invalidate(); };
  if (now) run(); else mathTimer = setTimeout(run, 140);
}
// re-draws answers, sliders, steps and the graph without touching the inputs (so typing isn't interrupted)
function refreshMathPanel() {
  if (!mathEd) return;
  const it = mathEd.it, res = S.mathRes.get(it.id) || [], rows = $("#mpRows").querySelectorAll(".mp-row");
  const graph = graphableRows(it, true); let gi = 0;
  rows.forEach(row => {
    const i = +row.dataset.i, r = res[i] || { show: "", cls: "" }, line = it.lines[i] || "";
    const gut = row.querySelector(".mp-gut"), out = row.querySelector(".mp-out"), extra = row.querySelector(".mp-extra");
    const gIdx = graph.findIndex(g => g.i === i);
    gut.innerHTML = ""; out.innerHTML = ""; extra.innerHTML = "";
    if (gIdx >= 0) gut.append(el("span", { class: "mp-dot", style: { background: MX.GRAPH_COLORS[gIdx % MX.GRAPH_COLORS.length] } })); else gut.append(el("span", { class: "mp-num", text: String(i + 1) }));
    if (r.show && r.show !== "graphable") {
      const chip = el("button", { class: "mp-chip " + r.cls + (r.tex ? " tex" : ""), title: "Change how this answer is shown" });
      if (r.tex && r.cls === "val") chip.append(texEl(r.tex, "mp-chiptex")); else chip.textContent = r.cls === "err" ? "?" : r.show;
      chip.addEventListener("click", e => { e.stopPropagation(); rowFormatMenu(chip, i); });
      out.append(chip);
      if (it.rowFmt && it.rowFmt[i]) out.append(el("span", { class: "mp-fmt", text: fmtLabel(it.rowFmt[i]) }));
    }
    if (r.steps && r.steps.length) {
      const open = mathEd.open.has(i);
      out.append(el("button", { class: "mp-act" + (open ? " on" : ""), text: open ? "Hide steps" : "Steps", onclick: () => { open ? mathEd.open.delete(i) : mathEd.open.add(i); refreshMathPanel(); } }));
    }
    if (r.steps && r.steps.length) {
      const on = !!(it.cSteps && it.cSteps[i]);
      out.append(el("button", { class: "mp-act" + (on ? " on" : ""), text: on ? "✓ On canvas" : "On canvas", title: "Show these steps on the canvas under the block", onclick: () => setCanvasSteps(it, [i], !on) }));
    }
    if (r.sym) out.append(el("button", { class: "mp-act", text: "Use", title: "Put this result on a new line so you can keep working with it", onclick: () => useResult(i, r) }));
    if (r.hint) extra.append(el("p", { class: "mp-hint", text: "Why ✗: " + r.hint }));
    if (r.cls === "err" && r.err) extra.append(el("p", { class: "mp-hint warn", text: "Couldn't read this: " + r.err }));
    // sliders --> a line like "a = 2" gets one, a graph with unknown letters offers to add them
    const a = MX.analyze(line);
    if (a.kind === "assign" && /^[a-zA-Z](_\w+)?$/.test(a.name) && !["x", "y", "e"].includes(a.name) && /^-?\d*\.?\d+$/.test(a.rhs.trim())) extra.append(sliderFor(i, a));
    if (gIdx >= 0) {
      const missing = (graph[gIdx].c.params || []).filter(p => !S.mathScope.has(p));
      if (missing.length) { const box = el("div", { class: "mp-addsl" }, el("span", { text: "add slider:" })); for (const p of missing) box.append(el("button", { class: "mp-act", text: p, onclick: () => insertMathRow(0, `${p} = 1`) })); extra.append(box); }
    }
    if (mathEd.open.has(i) && r.steps) extra.append(renderSteps(r.steps));
  });
  drawMathGraph(graph);
  markFocus();
}
function sliderFor(i, a) {
  const it = mathEd.it, v = parseFloat(a.rhs);
  const span = Math.max(10, Math.ceil(Math.abs(v) * 1.5));
  const rng = el("input", { type: "range", min: String(-span), max: String(span), step: Math.abs(v) < 1 && v !== 0 ? "0.01" : "0.1", value: String(v), "aria-label": a.name });
  rng.addEventListener("input", () => {
    const val = +(+rng.value).toFixed(rng.step === "0.01" ? 2 : 1);
    it.lines[i] = `${a.name} = ${val}`; it.tex[i] = null;
    const f = mathEd.fields[i]; if (f) { f.set(it.lines[i]); if (f.mq) it.tex[i] = f.mq.latex(); }
    recomputeMath(true); invalidateShape(it); invalidate();
    const res = S.mathRes.get(it.id) || []; drawMathGraph(graphableRows(it, true));
    $("#mpRows").querySelectorAll(".mp-row").forEach(row => { const k = +row.dataset.i, chip = row.querySelector(".mp-chip"); if (chip && res[k]) chip.textContent = res[k].show; });
  });
  rng.addEventListener("change", () => refreshMathPanel());
  return el("div", { class: "mp-slider" }, el("span", { text: String(-span) }), rng, el("span", { text: String(span) }));
}
// Symbolab style steps --> each step: what to do, the rule used, and the maths
function renderSteps(steps) {
  const box = el("div", { class: "mp-steps" });
  const add = (list, into, depth) => {
    for (const s of list) {
      const st = el("div", { class: "st-step" + (s.final ? " final" : "") });
      st.append(el("div", { class: "st-title", text: s.title }));
      if (s.text) st.append(el("p", { class: "st-text", text: s.text }));
      if (s.rule) st.append(texEl(s.rule, "st-rule"));
      if (s.note) st.append(texEl(s.note, "st-note"));
      if (s.math) st.append(texEl(s.math, "st-math"));
      if (s.mat) st.append(matEl(s.mat));
      if (s.table) st.append(tableEl(s.table));
      if (s.sub && s.sub.length) {
        const inner = el("div", { class: "st-sub", hidden: true });
        const tog = el("button", { class: "st-more", text: `Show ${s.sub.length} more step${s.sub.length === 1 ? "" : "s"}`, onclick: () => { inner.hidden = !inner.hidden; tog.textContent = inner.hidden ? `Show ${s.sub.length} more step${s.sub.length === 1 ? "" : "s"}` : "Hide"; } });
        add(s.sub, inner, depth + 1);
        st.append(tog, inner);
      }
      into.append(st);
    }
  };
  add(steps, box, 0);
  return box;
}
function matEl(m) {
  const g = el("div", { class: "st-mat", style: { gridTemplateColumns: `repeat(${m.rows[0] ? m.rows[0].length : 1}, auto)` } });
  m.rows.forEach(r => r.forEach((v, j) => g.append(el("span", { class: m.aug != null && j === m.aug ? "aug" : "", text: v }))));
  return el("div", { class: "st-matwrap" }, g);
}
function tableEl(t) {
  const tb = el("table", { class: "st-table" + (t.kmap ? " kmap" : "") });
  tb.append(el("tr", {}, ...t.head.map(h => el("th", { text: h }))));
  for (const r of t.rows) tb.append(el("tr", {}, ...r.map((v, j) => el(j === 0 && t.kmap ? "th" : "td", { text: v, class: !t.kmap && j === r.length - 1 && t.head.length > 2 ? "out" : t.kmap && v === "1" && j ? "one" : "" }))));
  return el("div", { class: "st-tablewrap" }, tb);
}
function texEl(latex, cls) {
  const span = el("div", { class: cls });
  const q = mqReady();
  latex = latex.split("\\,").join("\\ ");
  if (q) { const inner = el("span"); span.append(inner); try { inner.textContent = latex; q.StaticMath(inner); } catch (_) { inner.textContent = latex; } }
  else span.textContent = latex.replace(/\\left|\\right|\\,|\\quad/g, " ").replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1)/($2)").replace(/[{}\\]/g, "");
  return span;
}
function setCanvasSteps(it, rows, on) {
  it.cSteps = Object.assign({}, it.cSteps || {});
  for (const i of rows) { if (on) it.cSteps[i] = true; else delete it.cSteps[i]; }
  if (!Object.keys(it.cSteps).length) delete it.cSteps;
  invalidateShape(it); invalidate(); markDirty(); refreshMathPanel();
}
function useResult(i, r) {
  const it = mathEd.it; let text = r.sym;
  const m = /^([A-Za-z])(\(.*?\))\s*=\s*(.*)$/.exec(text);
  if (m) { // pick a name that isn't taken yet (F, G, H … for antiderivatives, D, g, h … for derivatives)
    const pool = m[1] === "F" ? ["F", "G", "H", "P", "Q", "R"] : m[1] === "D" ? ["g", "h", "k", "p", "q", "D"] : [m[1]];
    const used = new Set(it.lines.map(l => (/^\s*([A-Za-z])\s*\(/.exec(l) || [])[1]).filter(Boolean));
    const name = pool.find(n => !used.has(n)) || pool[0];
    text = `${name}${m[2]} = ${m[3]}`;
  }
  text = text.replace(/\blog\(/g, "ln(").replace(/\blog10\(/g, "log(");
  insertMathRow(i + 1, text);
  toast("Added on the next line. Now you can use it, e.g. F(2) − F(0).", 2200);
}
function formatItems(cur, apply, extraItems = []) {
  const items = MX.FORMATS.map(([m, label]) => ({ label: (((cur && cur.mode) || "auto") === m ? "✓ " : "    ") + label, action: () => { if (["fixed", "sig", "sci", "eng"].includes(m)) digitsMenu(m, cur, apply); else apply({ mode: m }); } }));
  return [...items, ...extraItems];
}
let fmtAnchor = null;
function digitsMenu(mode, cur, apply) {
  const label = mode === "fixed" ? "decimal places" : "significant figures";
  setTimeout(() => menu(fmtAnchor, [2, 3, 4, 5, 6, 8, 10].map(d => ({ label: `${(cur && cur.mode === mode && (cur.digits || 4) === d) ? "✓ " : "    "}${d} ${label}`, action: () => apply({ mode, digits: d }) }))), 0);
}
function blockFormatMenu(anchor) {
  const it = mathEd.it; fmtAnchor = anchor;
  menu(anchor, [{ label: "Show answers as", disabled: true }, ...formatItems(it.fmt, f => { it.fmt = f.mode === "auto" ? undefined : f; if (!it.fmt) delete it.fmt; mathChanged(true); $("#mpFmt").textContent = "Answer: " + fmtLabel(it.fmt); markDirty(); })]);
}
function rowFormatMenu(anchor, i) {
  const it = mathEd.it, cur = (it.rowFmt && it.rowFmt[i]) || it.fmt; fmtAnchor = anchor;
  const set = f => { it.rowFmt = it.rowFmt || {}; it.rowFmt[i] = f; mathChanged(true); markDirty(); };
  const extra = it.rowFmt && it.rowFmt[i] ? ["sep", { label: "Same as the rest of the block", action: () => { delete it.rowFmt[i]; if (!Object.keys(it.rowFmt).length) delete it.rowFmt; mathChanged(true); markDirty(); } }] : [];
  menu(anchor, [{ label: "Show this answer as", disabled: true }, ...formatItems(cur, set, extra)]);
}
function mathMoreMenu(anchor) {
  const it = mathEd.it;
  menu(anchor, [
    { label: it.practice ? (it.practice.shown ? "Hide the answer" : "Show the answer") : "Practice with new numbers", icon: "practice", action: () => { if (it.practice) { it.practice.shown = !it.practice.shown; S.mathSig = ""; mathChanged(true); markDirty(); } else practiceFrom(it); } },
    { label: "Ask the tutor", icon: "math", action: () => { const t = $("#mcTutor"); t.hidden = false; kbTarget = $("#mtQ"); if (!aiReady()) askTutor(); else $("#mtQ").focus(); } },
    { label: "Put the graph on the canvas", icon: "graph", action: () => graphFromMath(it) },
    (() => { const res = S.mathRes.get(it.id) || [], withSteps = res.map((r, i) => r && r.steps && r.steps.length ? i : -1).filter(i => i >= 0), allOn = withSteps.length && withSteps.every(i => it.cSteps && it.cSteps[i]);
      return { label: allOn ? "Hide steps from the canvas" : "Show all steps on the canvas", icon: "eye", disabled: !withSteps.length, action: () => setCanvasSteps(it, withSteps, !allOn) }; })(),
    { label: "Read an equation from a photo", icon: "image", action: () => photoMenu($("#mpCam")) },
    "sep",
    { label: prefs.mathPlain ? "Use typed math (fractions, powers)" : "Use plain text input", icon: "keyboard", action: () => { prefs.mathPlain = !prefs.mathPlain; savePrefs(); buildMathPanel(); focusRow(mathEd.focus); } },
    { label: "What can I type?", icon: "page", action: mathHelp }
  ], { align: "right" });
}
function mathHelp() {
  modal((box, done) => {
    const rows = [["2x + 3 = 11", "solves it, with steps"], ["∫ x² sin(x) dx", "antiderivative F(x), with steps"], ["∫ from 0 to 1 (type int, then _ and ^)", "definite integral, exact if possible"], ["F(x) = ∫ 2x dx", "saves the antiderivative as F so F(3) − F(1) works"], ["d/dx x³ + 2x  (or d/dx as a fraction)", "derivative with steps"], ["lim x→0 sin(x)/x  (type lim, then _)", "limit, with L'Hôpital if needed"], ["solve x + y = 3, x − y = 1", "systems"], ["factor x² − 5x + 6 · expand (x+1)³", "rewrite"], ["y = x² + a", "graph + a slider for a"], ["rref([1,2;3,4]) · det(A) · inv(A) · eig(A)", "matrices, with row operations as steps"], ["45 to bin · hex(255) · twos(-5, 8)", "bases and two's complement"], ["AND(0b1100, 0b1010) · shl(5, 2)", "bitwise operations, bit by bit"], ["truth A'B + AB · kmap m(0,1,3,7)", "truth table, K-map, simplified"], ["5 kΩ · 2 mA", "units (plain text input works best)"]];
    box.append(el("h2", { text: "What you can type" }), el("div", { class: "mp-helplist" }, ...rows.map(([a, b]) => el("div", {}, el("code", { text: a }), el("span", { text: b })))),
      el("p", { class: "help-text", text: "Tap an answer to show it as exact, decimal, rounded, scientific, engineering or a fraction. Tap Steps to see how it was worked out, and Use to keep working with the result." }),
      el("div", { class: "actions" }, el("button", { class: "btn primary", text: "Got it", onclick: () => done() })));
  });
}
// live preview graph at the bottom of the panel
function drawMathGraph(graph) {
  const box = $("#mpGraph");
  if (!mathEd || !graph.length) { box.hidden = true; return; }
  box.hidden = false;
  const cvs = box.querySelector("canvas"), w = box.clientWidth || 360, h = 220, dpr = Math.min(3, window.devicePixelRatio || 1);
  if (cvs.width !== Math.round(w * dpr) || cvs.height !== Math.round(h * dpr)) { cvs.width = Math.round(w * dpr); cvs.height = Math.round(h * dpr); cvs.style.height = h + "px"; }
  const g = mathEd.g || (mathEd.g = { rows: [], params: {}, view: MX.defaultView(w, h) });
  g.rows = graph.map((x, k) => ({ src: x.src, color: MX.GRAPH_COLORS[k % MX.GRAPH_COLORS.length], _c: x.c }));
  for (const r of g.rows) for (const p of r._c.params || []) if (!(p in g.params)) g.params[p] = 1;
  const c = cvs.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  try { MX.drawGraph(c, g, S.mathScope, w, h, dpr, graphTheme(darkScheme.matches)); } catch (e) { console.warn(e); }
}
function bindMathGraph() {
  const box = $("#mpGraph"), cvs = box.querySelector("canvas"), pts = new Map(); let last = null;
  const redraw = () => mathEd && drawMathGraph(graphableRows(mathEd.it, true));
  const zoom = (f, fx = 0.5, fy = 0.5) => { const g = mathEd && mathEd.g; if (!g) return; if (MX.is3D(g)) { const v3 = g.view3 || (g.view3 = MX.defaultView3()); v3.r = G.clamp(v3.r * f, 0.05, 1e6); } else { const v = g.view, cx = v.xmin + (v.xmax - v.xmin) * fx, cy = v.ymax - (v.ymax - v.ymin) * fy; v.xmin = cx - (cx - v.xmin) * f; v.xmax = cx + (v.xmax - cx) * f; v.ymin = cy - (cy - v.ymin) * f; v.ymax = cy + (v.ymax - cy) * f; } redraw(); };
  cvs.addEventListener("pointerdown", e => { cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = null; });
  cvs.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId) || !mathEd || !mathEd.g) return;
    const prev = pts.get(e.pointerId), cur = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, cur);
    const g = mathEd.g, r = cvs.getBoundingClientRect();
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (last) zoom(last / d, ((a.x + b.x) / 2 - r.left) / r.width, ((a.y + b.y) / 2 - r.top) / r.height); last = d; return; }
    if (MX.is3D(g)) { const v3 = g.view3 || (g.view3 = MX.defaultView3()); v3.az += (cur.x - prev.x) * 0.01; v3.el = G.clamp(v3.el + (cur.y - prev.y) * 0.01, -1.5, 1.5); redraw(); return; }
    const v = g.view, dx = (cur.x - prev.x) / r.width * (v.xmax - v.xmin), dy = (cur.y - prev.y) / r.height * (v.ymax - v.ymin);
    v.xmin -= dx; v.xmax -= dx; v.ymin += dy; v.ymax += dy; redraw();
  });
  const up = e => { pts.delete(e.pointerId); last = null; };
  cvs.addEventListener("pointerup", up); cvs.addEventListener("pointercancel", up);
  cvs.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); const r = cvs.getBoundingClientRect(); zoom(Math.exp(e.deltaY * 0.0015), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
  $("#mpGIn").addEventListener("click", () => zoom(1 / 1.4));
  $("#mpGOut").addEventListener("click", () => zoom(1.4));
  $("#mpGReset").addEventListener("click", () => { if (mathEd && mathEd.g) { const b = $("#mpGraph"); mathEd.g.view = MX.defaultView(b.clientWidth || 360, 220); delete mathEd.g.view3; redraw(); } });
  $("#mpGPlace").addEventListener("click", () => { if (mathEd) graphFromMath(mathEd.it, mathEd.g); });
}
// ---------- equation from a photo --> crop it, read it, put it in the panel with the steps already open ----------
const PHOTO_PROMPT = `You read math from a photo for a math app. Write each problem in the photo as LaTeX, one problem per line. No explanations, no $ signs, no numbering, no solutions.
Write them so the app can work them out:
- derivatives as \\frac{d}{dx}\\left(...\\right)
- integrals as \\int ... dx, or \\int_{a}^{b} ... dx when there are bounds
- limits as \\lim_{x\\to a} ...
- equations as they are, like 2x+3=11
- a system of equations on ONE line, separated by commas, starting with \\operatorname{solve}
- if the task says simplify, factor or expand, start the line with \\operatorname{simplify}, \\operatorname{factor} or \\operatorname{expand}
Copy handwriting exactly, even if it looks wrong. If there is no math in the photo, reply NONE.`;
function photoMenu(anchor) {
  menu(anchor, [
    { label: "Take a photo", icon: "image", action: () => photoMath("environment") },
    { label: "Choose from Photos", icon: "image", action: () => photoMath(null) }
  ], { align: "right" });
}
function loadImg(file) {
  return new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => res(im); im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("bad image")); }; im.src = url; });
}
// drag a box around the equation (or use the whole photo), rotate if it came in sideways
function cropDialog(img) {
  return modal((box, done) => {
    let rot = 0, sel = null, start = null;
    const cv = document.createElement("canvas"), boxEl = el("div", { class: "crop-box", hidden: true });
    const paint = () => {
      const w = rot % 2 ? img.naturalHeight : img.naturalWidth, h = rot % 2 ? img.naturalWidth : img.naturalHeight, k = Math.min(1, 2000 / Math.max(w, h));
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height);
      x.save(); x.translate(cv.width / 2, cv.height / 2); x.rotate(rot * Math.PI / 2); x.scale(k, k); x.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2); x.restore();
      sel = null; boxEl.hidden = true; useBtn.textContent = "Use whole photo";
    };
    const stage = el("div", { class: "crop-stage" }, cv, boxEl);
    const local = e => { const r = cv.getBoundingClientRect(); return { x: G.clamp(e.clientX - r.left, 0, r.width), y: G.clamp(e.clientY - r.top, 0, r.height) }; };
    stage.addEventListener("pointerdown", e => { e.preventDefault(); stage.setPointerCapture(e.pointerId); start = local(e); });
    stage.addEventListener("pointermove", e => {
      if (!start) return; const p = local(e);
      sel = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
      Object.assign(boxEl.style, { left: sel.x + "px", top: sel.y + "px", width: sel.w + "px", height: sel.h + "px" }); boxEl.hidden = false;
    });
    stage.addEventListener("pointerup", () => { start = null; if (sel && (sel.w < 14 || sel.h < 14)) { sel = null; boxEl.hidden = true; } useBtn.textContent = sel ? "Read the selection" : "Use whole photo"; });
    const finish = () => {
      const r = cv.getBoundingClientRect(), k = cv.width / r.width;
      const s0 = sel ? { x: sel.x * k, y: sel.y * k, w: sel.w * k, h: sel.h * k } : { x: 0, y: 0, w: cv.width, h: cv.height };
      const f = Math.min(1, 1600 / Math.max(s0.w, s0.h)), out = document.createElement("canvas");
      out.width = Math.max(1, Math.round(s0.w * f)); out.height = Math.max(1, Math.round(s0.h * f));
      out.getContext("2d").drawImage(cv, s0.x, s0.y, s0.w, s0.h, 0, 0, out.width, out.height);
      done(out.toDataURL("image/jpeg", 0.88));
    };
    const useBtn = el("button", { class: "btn primary", text: "Use whole photo", onclick: finish });
    box.classList.add("wide");
    box.append(el("h2", { text: "Equation from a photo" }), el("p", { class: "help-text", text: "Drag a box around the equation you want, or use the whole photo." }),
      el("div", { class: "crop" }, stage, el("div", { class: "crop-tools" }, el("button", { class: "btn small", html: icon("rotate") + "<span>Rotate</span>", onclick: () => { rot = (rot + 1) % 4; paint(); } }))),
      el("div", { class: "actions" }, el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }), useBtn));
    paint();
  });
}
function showPhotoStrip(src, msg) {
  const p = $("#mpPhoto"); p.innerHTML = ""; p.hidden = false;
  const x = iconBtn("close", "Hide photo", { class: "ib sm dim" }); x.addEventListener("click", () => { p.hidden = true; p.innerHTML = ""; });
  p.append(el("img", { src, alt: "Your photo" }), el("p", { text: msg }), x);
}
async function photoMath(capture) {
  const file = await pickFile("image/*", false, capture);
  if (!file || !mathEd) return;
  let img; try { img = await loadImg(file); } catch (_) { toast("Couldn't open that picture."); return; }
  const shot = await cropDialog(img); URL.revokeObjectURL(img.src);
  if (!shot || !mathEd) return;
  showPhotoStrip(shot, "Reading the equation…");
  if (!aiReady()) {
    const go = await choiceDialog({ title: "Read the equation", body: "Reading math from a photo uses the optional AI service with your own free key (the same one as the tutor). Without a key, the photo stays at the top of the panel so you can type it in.",
      options: [{ value: "setup", label: "Set up the free key", desc: "Takes a minute, the steps are shown", icon: "math" }, { value: "type", label: "I'll type it myself", desc: "Keep the photo next to the lines", icon: "keyboard" }] });
    if (go !== "setup" || !(await openAiSetup())) { if (mathEd) { showPhotoStrip(shot, "Type what's in the photo into the lines below."); focusRow(mathEd.it.lines.length - 1); } return; }
  }
  try {
    const lines = parsePhotoLatex(await callVision(PHOTO_PROMPT, shot));
    if (!mathEd) return;
    if (!lines.length) { showPhotoStrip(shot, "Couldn't find math in this photo. Try a closer crop, or type it in."); return; }
    insertPhotoLines(lines);
    showPhotoStrip(shot, `Read ${lines.length} line${lines.length === 1 ? "" : "s"}. Check ${lines.length === 1 ? "it matches" : "they match"} the photo, tap a line to fix it.`);
  } catch (e) { if (mathEd) showPhotoStrip(shot, "Couldn't read it: " + (e.message || e)); }
}
// cleans up what the AI sends back --> one LaTeX line per problem, in forms MathQuill understands
function parsePhotoLatex(raw) {
  const t = String(raw || "").replace(/```[a-zA-Z]*/g, "").trim();
  if (/^none\.?$/i.test(t)) return [];
  return t.split(/\n+/).map(l => l.trim()
    .replace(/^\$+|\$+$/g, "").replace(/^\\\[|\\\]$/g, "").replace(/^\\\(|\\\)$/g, "").replace(/^(\d+[.)]|[-•*])\s+/, "")
    .replace(/\\[dt]frac/g, "\\frac").replace(/\\displaystyle|\\limits|\\left\.|\\right\./g, "").replace(/\\mathrm\{d\}\s*([a-zA-Z])/g, "d$1")
    .replace(/\\[,;:!]/g, " ").replace(/\\times/g, "\\cdot").replace(/\\text\{\s*d\s*\}/g, "d").replace(/\\(begin|end)\{[a-z*]+\}/g, "").replace(/&/g, "").replace(/\\\\/g, ",").trim())
    .filter(l => l && !/^none\.?$/i.test(l)).slice(0, 12);
}
function insertPhotoLines(lines) {
  const it = mathEd.it;
  let at = mathEd.focus;
  if (at >= it.lines.length || (it.lines[at] || "").trim()) at = it.lines.length;
  let removed = 0;
  if (at < it.lines.length && !it.lines[at].trim()) { it.lines.splice(at, 1); it.tex.splice(at, 1); removed = 1; }
  const rows = [];
  if (at > 0 && (it.lines[at - 1] || "").trim()) rows.push(null); // a blank line keeps it apart from the work above
  lines.forEach((L, k) => { if (k) rows.push(null); rows.push(L); }); // and each problem gets solved on its own
  rows.forEach((L, k) => { it.lines.splice(at + k, 0, L == null ? "" : latexToText(L)); it.tex.splice(at + k, 0, L == null ? "" : L); });
  const net = rows.length - removed;
  if (net && it.rowFmt) it.rowFmt = shiftKeys(it.rowFmt, at, net);
  if (net && it.cSteps) it.cSteps = shiftKeys(it.cSteps, at, net);
  if ((it.lines[it.lines.length - 1] || "").trim()) { it.lines.push(""); it.tex.push(""); }
  rows.forEach((L, k) => { if (L != null) mathEd.open.add(at + k); });
  mathChanged(true); buildMathPanel();
  const first = $("#mpRows").querySelector(`.mp-row[data-i="${at + (rows[0] == null ? 1 : 0)}"]`); if (first) first.scrollIntoView({ block: "start", behavior: "smooth" });
  revealMathBlock();
}
function closeMath() {
  if (!mathEd) return;
  const { it, isNew, before } = mathEd; mathEd = null; clearTimeout(mathTimer);
  $("#mathPanel").hidden = true; showKb(false, true); layoutMathPanel();
  if (document.activeElement && $("#mathPanel").contains(document.activeElement)) document.activeElement.blur();
  $("#mpRows").innerHTML = ""; $("#mpPhoto").hidden = true; $("#mpPhoto").innerHTML = "";
  while (it.lines.length && !it.lines[it.lines.length - 1].trim()) it.lines.pop();
  it.tex = (it.tex || []).slice(0, it.lines.length);
  const empty = !it.lines.some(l => l.trim());
  if (isNew) {
    if (empty) removeItem(it);
    else { it.z = ++S.maxZ; S.list.sort((p, q) => p.z - q.z); pushOp({ added: [it] }); }
  } else if (empty) {
    restore(it, before); removeItem(it); pushOp({ removed: [it] });
  } else if (JSON.stringify([before.lines, before.check, before.fmt, before.rowFmt, before.cSteps]) !== JSON.stringify([it.lines, it.check, it.fmt, it.rowFmt, it.cSteps])) {
    pushOp({ xf: [{ it, a: before, b: snap(it) }] });
  }
  invalidateShape(it); recomputeMath(true); markDirty(); invalidate();
}
function graphableRows(it, detailed) {
  const rows = [];
  it.lines.forEach((line, i) => {
    if (!line.trim()) return;
    const a = MX.analyze(line);
    if (a.kind === "func" && a.params.length === 1 && !/^(integral|derivative)\(|^d\/d/.test(a.rhs.trim())) { const src = `${a.name}(x)`; rows.push({ i, src, c: MX.compileRow(src, S.mathScope) }); return; }
    if (a.kind === "func") { const src = `${a.name}(x)`, c = MX.compileRow(src, S.mathScope); if (c.type !== "error" && c.type !== "empty") rows.push({ i, src, c }); return; }
    if (["deriv", "solve", "simplify", "expand", "factor", "cont", "integral", "limit", "matop", "base", "twos", "bits", "logic"].includes(a.kind)) return;
    const c = MX.compileRow(line, S.mathScope);
    if (c.type === "empty" || c.type === "error") return;
    if (a.kind === "expr" && c.type === "fx" && !MX.freeSymbols(a.expr, S.mathScope).has("x")) return;
    if (a.kind === "assign" && !MX.freeSymbols(a.rhs, S.mathScope).size) return;
    if (a.kind === "eq" && new Set([...MX.freeSymbols(a.lhs, S.mathScope), ...MX.freeSymbols(a.rhs, S.mathScope)]).size < 2) return;
    rows.push({ i, src: line.trim(), c });
  });
  return detailed ? rows : rows.map(r => r.src);
}
function graphFromMath(it, g) {
  const rows = graphableRows(it);
  if (!rows.length) { toast("Nothing to graph here yet. Try y = x², x² + y² = 9 or r = 2cos θ."); return; }
  const b = wbox(it), p = w2s(b.x1, (b.y0 + b.y1) / 2);
  if (mathEd) closeMath();
  const gr = createGraph(rows, Math.min(p.x + 260, W - 240), p.y);
  if (g && gr && g.view) { gr.view = Object.assign({}, g.view); if (g.view3) gr.view3 = Object.assign({}, g.view3); bumpGraph(gr); }
}

// ---------- math keyboard ----------
let kbTarget = null;
const KB = [
  ["x", "x"], ["y", "y"], ["π", "π"], ["e", "e"], ["√", "√("], ["^", "^"], ["x²", "²"], ["(", "("], [")", ")"], ["⌫", "BACK", "fn"],
  ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "÷", "op"], ["sin", "sin(", "fn"], ["cos", "cos(", "fn"], ["tan", "tan(", "fn"], ["ln", "ln(", "fn"], ["log", "log(", "fn"], ["=", "=", "op"],
  ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×", "op"], ["d/dx", "d/dx ", "fn"], ["∫", "integral(|, x, 0, 1)", "fn"], ["lim", "limit(|, x, 0)", "fn"], ["Σ", "series(|, n, 1, 10)", "fn"], ["<", "<", "op"], [">", ">", "op"],
  ["1", "1"], ["2", "2"], ["3", "3"], ["−", "−", "op"], ["θ", "θ"], ["solve", "solve ", "fn"], ["[ ]", "[|]", "fn"], [",", ","], ["←", "LEFT", "fn"], ["→", "RIGHT", "fn"],
  ["0", "0"], [".", "."], ["+", "+", "op"], ["a", "a"], ["t", "t"], ["to", " to ", "fn"], ["i", "i"], ["⏎", "ENTER", "go"]
];
function buildKb() {
  const kb = $("#mathKb"); if (kb.childElementCount) return;
  for (const [label, val, cls] of KB) {
    const b = el("button", { class: "kk" + (cls ? " " + cls : ""), text: label, "aria-label": label, type: "button" });
    b.addEventListener("pointerdown", e => { e.preventDefault(); kbPress(val); });
    kb.append(b);
  }
}
function showKb(on, keepPref) {
  buildKb();
  $("#mathKb").hidden = !on;
  for (const t of $("#mathPanel").querySelectorAll(".mp-field textarea, .mp-plain")) t.setAttribute("inputmode", on ? "none" : "text");
  $("#mpKb").setAttribute("aria-pressed", String(on));
  if (!keepPref) { prefs.mathKb = on; savePrefs(); }
  positionMathCard();
}
function kbPress(val) {
  const t = kbTarget; if (!t) return;
  if (t.mq) { mqPress(t.mq, val); return; }
  const s = t.selectionStart, e2 = t.selectionEnd;
  if (val === "BACK") { if (s === e2 && s > 0) t.setRangeText("", s - 1, s, "end"); else t.setRangeText("", s, e2, "end"); }
  else if (val === "LEFT") t.setSelectionRange(Math.max(0, s - 1), Math.max(0, s - 1));
  else if (val === "RIGHT") t.setSelectionRange(s + 1, s + 1);
  else if (val === "ENTER") { if (t.tagName === "TEXTAREA") t.setRangeText("\n", s, e2, "end"); else t.blur(); }
  else {
    const caret = val.indexOf("|"), text = val.replace("|", "");
    t.setRangeText(text, s, e2, "end");
    if (caret >= 0) { const p = s + caret; t.setSelectionRange(p, p); }
  }
  t.dispatchEvent(new Event("input", { bubbles: true }));
}

// the math keys --> MathQuill commands, so ÷ makes a real fraction and √ a real root
function mqPress(mf, val) {
  const i = mathEd ? mathEd.focus : 0;
  const map = {
    "BACK": () => mf.keystroke("Backspace"), "LEFT": () => mf.keystroke("Left"), "RIGHT": () => mf.keystroke("Right"),
    "ENTER": () => mathEd && insertMathRow(i + 1, ""),
    "√(": () => mf.cmd("\\sqrt"), "^": () => mf.cmd("^"), "²": () => mf.write("^2"), "÷": () => mf.cmd("\\frac"), "×": () => mf.cmd("\\cdot"), "−": () => mf.typedText("-"),
    "π": () => mf.cmd("\\pi"), "θ": () => mf.cmd("\\theta"),
    "d/dx ": () => { mf.write("\\frac{d}{dx}\\left(\\right)"); mf.keystroke("Left"); },
    "integral(|, x, 0, 1)": () => { mf.write("\\int_{0}^{1}dx"); mf.keystroke("Left"); mf.keystroke("Left"); },
    "limit(|, x, 0)": () => mf.write("\\lim_{x\\to 0}"),
    "series(|, n, 1, 10)": () => { mf.write("\\sum_{n=1}^{10}"); },
    "solve ": () => mf.typedText("solve "), "[|]": () => mf.typedText("["), " to ": () => mf.typedText(" to ")
  };
  if (map[val]) map[val](); else if (/^[a-z]+\($/.test(val)) mf.typedText(val); else mf.typedText(val);
  mf.focus();
}
// ---------- graphs ----------
let graphEd = null, graphSaveTimer = 0;
function scheduleGraphSave() { clearTimeout(graphSaveTimer); graphSaveTimer = setTimeout(() => markDirty(), 500); }
function createGraph(rows, sx, sy) {
  const w = 460, h = 320, u = 1 / S.cam.z;
  sx = G.clamp(sx, w / 2 + 16, Math.max(w / 2 + 16, W - 360 - w / 2)); sy = G.clamp(sy, h / 2 + 130, Math.max(h / 2 + 130, H - h / 2 - 70));
  const tl = s2w(sx - w / 2, sy - h / 2);
  const it = { id: uid(), t: "gr", rows: (rows.length ? rows : ["y = x^2"]).map((src, i) => ({ src, color: MX.GRAPH_COLORS[i % MX.GRAPH_COLORS.length] })), params: {}, view: MX.defaultView(w, h), w, h, ox: tl.x, oy: tl.y, u, rot: -S.cam.r };
  addItems([it]); openGraphPanel(it);
  return it;
}
function openGraphPanel(it) {
  if (mathEd) closeMath(); commitText(); closePopovers();
  if (graphEd && graphEd.it !== it) closeGraphPanel();
  graphEd = { it, before: snap(it) };
  S.sel = new Set([it.id]);
  $("#graphPanel").hidden = false; renderGraphPanel(); placeHud(); invalidate();
}
function closeGraphPanel() {
  if (!graphEd) return;
  const { it, before } = graphEd; graphEd = null;
  $("#graphPanel").hidden = true;
  if (S.map.has(it.id)) {
    const now = snap(it);
    if (JSON.stringify([before.rows, before.view, before.params]) !== JSON.stringify([now.rows, now.view, now.params])) pushOp({ xf: [{ it, a: before, b: now }] });
  }
  kbTarget = null; showKb(false, true); invalidate();
}
function bumpGraph(it) { it._v = (it._v || 0) + 1; invalidate(); scheduleGraphSave(); }
function zoomGraph(it, f, fx = 0.5, fy = 0.5) {
  if (MX.is3D(it)) { const v3 = it.view3 || (it.view3 = MX.defaultView3()); v3.r = G.clamp(v3.r * f, 0.05, 1e6); bumpGraph(it); return; }
  const v = it.view, cx = v.xmin + (v.xmax - v.xmin) * fx, cy = v.ymin + (v.ymax - v.ymin) * fy;
  v.xmin = cx - (cx - v.xmin) * f; v.xmax = cx + (v.xmax - cx) * f; v.ymin = cy - (cy - v.ymin) * f; v.ymax = cy + (v.ymax - cy) * f;
  bumpGraph(it);
}
const FITS = [["none", "No fit"], ["linear", "Linear"], ["quadratic", "Quadratic"], ["exp", "Exponential"], ["power", "Power"], ["log", "Logarithmic"]];
function renderGraphPanel() {
  if (!graphEd) return;
  const it = graphEd.it, p = $("#graphPanel"); ensureGraph(it);
  p.innerHTML = "";
  const close = iconBtn("close", "Done");
  close.addEventListener("click", closeGraphPanel);
  p.append(el("header", { class: "gp-head" }, el("h3", { text: "Graph" }), close));
  const list = el("div", { class: "gp-rows" });
  it.rows.forEach((row, i) => {
    const dot = el("button", { class: "gdot", "aria-label": "Change colour", style: { background: row.color } });
    dot.addEventListener("click", () => { const k = MX.GRAPH_COLORS.indexOf(row.color); row.color = MX.GRAPH_COLORS[(k + 1) % MX.GRAPH_COLORS.length]; dot.style.background = row.color; bumpGraph(it); });
    const inp = el("input", { class: "gin", id: `g-${it.id}-${i}`, value: row.src, placeholder: "y = x² or x² + y² = 9", spellcheck: "false", autocapitalize: "off", autocomplete: "off" });
    inp.addEventListener("focus", () => { kbTarget = inp; });
    inp.addEventListener("input", () => { row.src = inp.value; bumpGraph(it); ensureGraph(it); info.textContent = rowInfo(row); refreshParams(); });
    const eye = iconBtn(row.hidden ? "eyeoff" : "eye", row.hidden ? "Show" : "Hide", { class: "ib sm" + (row.hidden ? " off" : "") });
    eye.addEventListener("click", () => { row.hidden = !row.hidden; bumpGraph(it); renderGraphPanel(); });
    const del = iconBtn("close", "Remove", { class: "ib sm dim" });
    del.addEventListener("click", () => { it.rows.splice(i, 1); bumpGraph(it); renderGraphPanel(); });
    const info = el("div", { class: "gp-info", text: rowInfo(row) });
    const line = el("div", { class: "gp-row" }, dot, inp, eye, del);
    const wrap = el("div", { class: "gp-item" }, line, info);
    if (row._c && row._c.type === "points") {
      const sel = el("select", { class: "gsel", "aria-label": "Curve fit" });
      for (const [v, label] of FITS) { const o = el("option", { value: v, text: label }); if ((row.fit || "none") === v) o.selected = true; sel.append(o); }
      sel.addEventListener("change", () => { row.fit = sel.value; bumpGraph(it); info.textContent = rowInfo(row); });
      wrap.append(el("div", { class: "gp-fit" }, el("span", { text: "Curve fit" }), sel));
    }
    list.append(wrap);
  });
  const add = el("button", { class: "btn small", html: icon("plus") + "<span>Add expression</span>" });
  add.addEventListener("click", () => { it.rows.push({ src: "", color: MX.GRAPH_COLORS[it.rows.length % MX.GRAPH_COLORS.length] }); bumpGraph(it); renderGraphPanel(); const ins = p.querySelectorAll(".gin"); ins[ins.length - 1].focus(); });
  const params = el("div", { class: "gp-params" });
  function refreshParams() {
    params.innerHTML = "";
    const names = Object.keys(it.params || {}).filter(n => it.rows.some(r => r._c && (r._c.params || []).includes(n)));
    if (!names.length) return;
    params.append(el("h3", { text: "Sliders" }));
    for (const name of names) {
      const val = el("span", { class: "lval", text: String(it.params[name]) });
      const rng = el("input", { type: "range", min: "-10", max: "10", step: "0.1", value: String(it.params[name]), id: `gp-${it.id}-${name}`, "aria-label": name });
      rng.addEventListener("input", () => { it.params[name] = +rng.value; val.textContent = rng.value; bumpGraph(it); });
      params.append(el("label", { class: "gp-slider" }, el("b", { text: name }), rng, val));
    }
  }
  refreshParams();
  const view = el("div", { class: "gp-view" },
    el("button", { class: "btn small", onclick: () => zoomGraph(it, 1 / 1.4), html: icon("plus") + "<span>Zoom in</span>" }),
    el("button", { class: "btn small", onclick: () => zoomGraph(it, 1.4), html: '<svg class="i" viewBox="0 0 24 24"><path d="M6 12h12"/></svg><span>Zoom out</span>' }),
    el("button", { class: "btn small", onclick: () => { it.view = MX.defaultView(it.w, it.h); delete it.view3; bumpGraph(it); }, html: icon("fit") + "<span>Reset</span>" }));
  p.append(list, add, params, el("h3", { text: "View" }), view,
    el("p", { class: "help", text: "Drag on the graph to move around, scroll to zoom. Supports y = f(x), x = f(y), any equation in x and y, inequalities, r = f(θ), (x(t), y(t)), points (1,2),(3,4), vectors <3,4>, and in 3D z = f(x, y) or (x(t), y(t), z(t)). Letters like a and b become sliders." }));
}
function rowInfo(row) {
  const c = row._c; if (!c) return "";
  if (c.type === "error") return "Can't read this yet";
  if (c.type === "points") { if (row.fit && row.fit !== "none") { const f = MX.fitPoints(c.pts, row.fit); return f ? `${f.eq}   R² = ${f.r2.toFixed(4)}` : "This fit doesn't work for these points"; } return `${c.pts.length} points`; }
  return { surface: "3D surface: drag the graph to turn it", curve3: "3D curve, t from 0 to 2π", fx: "function of x", xy: "function of y", implicit: "curve", ineq: "region", polar: "polar curve", param: "parametric curve, t from 0 to 2π", vector: "vector from the origin", empty: "" }[c.type] || "";
}

// ---------- AI tutor (optional, uses the student's own free key) ----------
const AI_DEFAULT = { provider: "gemini", key: "", model: "gemini-3.5-flash-lite", base: "https://api.groq.com/openai/v1", omodel: "" };
const aiConf = () => Object.assign({}, AI_DEFAULT, lsGet("dp2:ai", {}));
const aiReady = () => { const c = aiConf(); return !!c.key && (c.provider === "gemini" ? !!c.model : !!(c.base && c.omodel)); };
async function openAiSetup() {
  const c = aiConf();
  const res = await modal((box, done) => {
    const prov = segmented("aiProv", [["gemini", "Google Gemini"], ["openai", "Other service"]], c.provider, v => { c.provider = v; sync(); });
    const key = el("input", { class: "field", id: "aiKey", type: "password", value: c.key, placeholder: "Paste your API key", autocomplete: "off" });
    const model = el("input", { class: "field", id: "aiModel", value: c.model, placeholder: "gemini-3.5-flash-lite", autocapitalize: "off" });
    const base = el("input", { class: "field", id: "aiBase", value: c.base, placeholder: "https://api.example.com/v1", autocapitalize: "off" });
    const omodel = el("input", { class: "field", id: "aiOModel", value: c.omodel, placeholder: "model name", autocapitalize: "off" });
    const gHelp = el("p", { class: "help-text" }, "Free key: open ", el("a", { href: "https://aistudio.google.com/app/apikey", target: "_blank", rel: "noopener", text: "aistudio.google.com/app/apikey" }), ", sign in with a Google account, tap Create API key and paste it here. If Google renames its models, change the model name.");
    const oHelp = el("p", { class: "help-text", text: "Any service with an OpenAI-style chat API works (for example Groq or OpenRouter, which have free models, or a model running on your own computer). Enter its address, model name and key." });
    const gBox = el("div", {}, el("label", { class: "flabel", for: "aiModel", text: "Model" }), model, gHelp);
    const oBox = el("div", {}, el("label", { class: "flabel", for: "aiBase", text: "Address" }), base, el("label", { class: "flabel", for: "aiOModel", text: "Model" }), omodel, oHelp);
    function sync() { gBox.hidden = c.provider !== "gemini"; oBox.hidden = c.provider === "gemini"; }
    sync();
    box.append(el("h2", { text: "AI tutor" }),
      el("p", { text: "Optional. When you tap Ask, your working in that math block is sent to the service you choose. Your key is kept on this iPad only." }),
      el("div", { class: "flabel", text: "Service" }), prov.node, el("label", { class: "flabel", for: "aiKey", text: "API key" }), key, gBox, oBox,
      el("div", { class: "actions" },
        c.key ? el("button", { class: "btn", text: "Remove key", onclick: () => done({ remove: true }) }) : null,
        el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }),
        el("button", { class: "btn primary", text: "Save", onclick: () => done({ provider: c.provider, key: key.value.trim(), model: model.value.trim(), base: base.value.trim(), omodel: omodel.value.trim() }) })));
  });
  if (!res) return false;
  if (res.remove) { lsSet("dp2:ai", {}); toast("AI tutor key removed"); return false; }
  lsSet("dp2:ai", res); toast(aiReady() ? "AI tutor ready" : "Add a key to use the tutor");
  return aiReady();
}
async function callTutor(system, user) {
  const c = aiConf();
  if (!navigator.onLine) throw new Error("The tutor needs internet. Everything else works offline.");
  let r, j;
  if (c.provider === "gemini") {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": c.key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }] })
    });
    j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 429 ? "You've used up the free tutor requests for now. Try again later." : (j.error && j.error.message) || `The service answered ${r.status}`);
    const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    return parts ? parts.map(p => p.text || "").join("").trim() : "No answer came back. Try rephrasing.";
  }
  r = await fetch(`${c.base.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` },
    body: JSON.stringify({ model: c.omodel, max_tokens: 500, messages: [{ role: "system", content: system }, { role: "user", content: user }] })
  });
  j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 429 ? "Rate limit reached. Try again in a minute." : (j.error && (j.error.message || j.error)) || `The service answered ${r.status}`);
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || "").trim() || "No answer came back.";
}
async function askTutor() {
  if (!mathEd) return;
  const out = $("#mtOut");
  if (!aiReady()) {
    out.innerHTML = "";
    out.append(el("p", { text: "The tutor is optional and uses your own free AI key. Driftpad's own step checks and hints work without it." }),
      el("button", { class: "btn small primary", text: "Set up the tutor", onclick: async () => { if (await openAiSetup()) askTutor(); } }));
    return;
  }
  const it = mathEd.it, res = S.mathRes.get(it.id) || [], q = $("#mtQ").value.trim();
  const work = it.lines.map((l, i) => { const r = res[i] || {}; return `${i + 1}. ${l || "(blank line)"}${r.show ? `   [app check: ${r.show}${r.hint ? " — " + r.hint : ""}]` : ""}`; }).join("\n");
  const system = "You are a friendly, concise math tutor for a computer engineering student working in a handwritten notes app. You see their working, one step per line, with the app's automatic checks in square brackets. Point to the first mistake or suggest the next step in at most 4 short sentences. Don't give the full solution unless they ask for it. Write math in plain text (x^2, sqrt(x), d/dx, integral).";
  const user = `My working:\n${work}\n\n${q || "Give me a hint for the next step, or tell me what's wrong."}`;
  out.innerHTML = ""; out.append(el("p", { class: "mt-wait", text: "Thinking…" }));
  $("#mtSend").disabled = true;
  try { const ans = await callTutor(system, user); out.innerHTML = ""; for (const para of ans.split(/\n{2,}/)) out.append(el("p", { text: para })); }
  catch (e) { out.innerHTML = ""; out.append(el("p", { class: "mt-err", text: e.message || String(e) }), el("button", { class: "btn small", text: "Tutor settings", onclick: () => openAiSetup() })); }
  finally { $("#mtSend").disabled = false; positionMathCard(); }
}

// Picture + question --> AI service (used to read handwriting for search)
async function callVision(prompt, dataUrl) {
  const c = aiConf();
  if (!navigator.onLine) throw new Error("This needs internet.");
  const b64 = dataUrl.split(",")[1];
  let r, j;
  if (c.provider === "gemini") {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": c.key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }, { inline_data: { mime_type: (/^data:([^;]+);/.exec(dataUrl) || [0, "image/png"])[1], data: b64 } }] }] })
    });
    j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 429 ? "The free limit for now is used up. Try again later; finished areas are kept." : (j.error && j.error.message) || `The service answered ${r.status}`);
    const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    return parts ? parts.map(p => p.text || "").join("") : "";
  }
  r = await fetch(`${c.base.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` },
    body: JSON.stringify({ model: c.omodel, max_tokens: 400, messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: dataUrl } }] }] })
  });
  j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 429 ? "Rate limit reached. Try again in a minute." : (j.error && (j.error.message || j.error)) || `The service answered ${r.status}`);
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
}

// ---------- pen presets + pen types ----------
const presetMatches = p => prefs.tool === p.tool && (p.tool === "hl" || prefs.pen === p.pen) && prefs.color[p.tool].toLowerCase() === p.col.toLowerCase() && prefs.size[p.tool] === p.size;
function presetRow() {
  const wrap = el("div", { class: "presets" });
  prefs.presets.forEach((p, i) => {
    const b = el("button", { class: "preset", "aria-pressed": String(presetMatches(p)), title: `${p.tool === "hl" ? "Highlighter" : (PEN_TYPES.find(x => x[0] === p.pen) || [0, "Pen"])[1]} · size ${p.size + 1}`, style: { color: ink(p.col, darkScheme.matches && p.tool !== "hl") } });
    b.innerHTML = icon(p.tool === "hl" ? "hl" : "pen-" + p.pen) + `<b style="height:${1.5 + p.size * 1.3}px"></b>`;
    let lp = 0;
    const del = () => menu(b, [{ label: "Delete preset", icon: "trash", danger: true, action: () => { prefs.presets.splice(i, 1); savePrefs(); renderOptions(); } }]);
    b.addEventListener("click", () => { if (lp === -1) { lp = 0; return; } applyPreset(p); });
    b.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") return; lp = setTimeout(() => { lp = -1; del(); }, 500); });
    b.addEventListener("pointerup", () => { if (lp > 0) clearTimeout(lp); });
    b.addEventListener("contextmenu", e => { e.preventDefault(); del(); });
    wrap.append(b);
  });
  const add = el("button", { class: "preset add", title: "Save the current pen as a preset", "aria-label": "Save preset", html: icon("plus") });
  add.addEventListener("click", () => {
    const t = prefs.tool === "hl" ? "hl" : "pen";
    const p = { tool: t, pen: t === "hl" ? "hl" : prefs.pen, col: prefs.color[t], size: prefs.size[t] };
    if (prefs.presets.some(q => q.tool === p.tool && q.pen === p.pen && q.col === p.col && q.size === p.size)) { toast("That preset already exists"); return; }
    prefs.presets.push(p); if (prefs.presets.length > 10) prefs.presets.shift(); savePrefs(); renderOptions(); toast("Preset saved. Press and hold a preset to delete it.", 2000);
  });
  wrap.append(add);
  return wrap;
}
function applyPreset(p) {
  if (p.tool !== "hl") prefs.pen = p.pen;
  prefs.color[p.tool] = p.col; prefs.size[p.tool] = p.size; savePrefs();
  if (prefs.tool !== p.tool) setTool(p.tool); else { renderOptions(); updateToolButtons(); }
}
function penTypeRow() {
  const wrap = el("div", { class: "pentypes" });
  for (const [k, label] of PEN_TYPES) {
    const b = iconBtn("pen-" + k, label, { "aria-pressed": String(prefs.pen === k) });
    b.addEventListener("click", () => { prefs.pen = k; savePrefs(); renderOptions(); });
    wrap.append(b);
  }
  return wrap;
}

// ---------- more tools ----------
function closeMoreTools() { const p = $("#eMoreTools"); if (p) p.hidden = true; }
function openMoreTools(anchor) {
  const pop = $("#eMoreTools");
  if (!pop.hidden) { pop.hidden = true; return; }
  closePopovers(); pop.innerHTML = "";
  const tile = (ic, label, on, fn) => { const b = el("button", { class: "mt-tile", "aria-pressed": String(!!on) }, el("span", { html: icon(ic) }), el("span", { text: label })); b.addEventListener("click", () => { fn(); pop.hidden = true; }); return b; };
  const grid = el("div", { class: "mt-grid" });
  for (const [t, label, ic] of MORE_TOOLS) grid.append(tile(ic, label, prefs.tool === t, () => setTool(t)));
  grid.append(tile("ruler", "Ruler", ruler.on, toggleRuler), tile("protractor", "Protractor", prot.on, toggleProt), tile("graph", "New graph", false, () => createGraph([], W / 2, H / 2)));
  pop.append(el("h3", { text: "More tools" }), grid);
  pop.hidden = false;
  const r = anchor.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  pop.style.top = (r.bottom + 10) + "px"; pop.style.left = G.clamp(r.left + r.width / 2 - pr.width / 2, 8, W - pr.width - 8) + "px";
}

// ---------- paper + templates ----------
function paperPreview(kind, dark) {
  const c = dark ? "rgba(255,255,255,.35)" : "#AEB6C4", bg = dark ? "#2B303B" : "#fff";
  const lines = { dots: [...Array(16)].map((_, i) => `<circle cx="${6 + (i % 4) * 9}" cy="${6 + Math.floor(i / 4) * 7}" r=".9" fill="${c}"/>`).join(""),
    grid: [8, 16, 24, 32].map(x => `<path d="M${x} 0V30" stroke="${c}"/>`).join("") + [7, 14, 21].map(y => `<path d="M0 ${y}H40" stroke="${c}"/>`).join(""),
    lines: [7, 13, 19, 25].map(y => `<path d="M0 ${y}H40" stroke="${c}"/>`).join(""),
    graph: [4, 8, 12, 16, 24, 28, 32, 36].map(x => `<path d="M${x} 0V30" stroke="${c}" stroke-width=".4"/>`).join("") + `<path d="M20 0V30M0 15H40" stroke="${c}"/>`,
    iso: [6, 14, 22].map(y => `<path d="M0 ${y}H40" stroke="${c}" stroke-width=".6"/>`).join("") + [-10, 0, 10, 20, 30].map(x => `<path d="M${x} 30L${x + 17} 0M${x + 17} 30L${x} 0" stroke="${c}" stroke-width=".6"/>`).join(""),
    music: [6, 9, 12, 15, 18].map(y => `<path d="M3 ${y}H37" stroke="${c}" stroke-width=".7"/>`).join(""),
    blank: "" };
  return `<svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true"><rect width="40" height="30" rx="3" fill="${bg}"/>${lines[kind] || ""}</svg>`;
}
function tplPreview(kind) {
  const c = "#AEB6C4", r = "#F1A7A7";
  const body = { ruled: [10, 14, 18, 22, 26, 30, 34, 38, 42].map(y => `<path d="M2 ${y}H34" stroke="${c}" stroke-width=".7"/>`).join("") + `<path d="M7 0V48" stroke="${r}" stroke-width=".7"/>`,
    narrow: [9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42].map(y => `<path d="M2 ${y}H34" stroke="${c}" stroke-width=".6"/>`).join("") + `<path d="M7 0V48" stroke="${r}" stroke-width=".7"/>`,
    grid: [6, 12, 18, 24, 30].map(x => `<path d="M${x} 0V48" stroke="${c}" stroke-width=".6"/>`).join("") + [6, 12, 18, 24, 30, 36, 42].map(y => `<path d="M0 ${y}H36" stroke="${c}" stroke-width=".6"/>`).join(""),
    graph: [3, 6, 9, 12, 15, 21, 24, 27, 30, 33].map(x => `<path d="M${x} 0V48" stroke="${c}" stroke-width=".3"/>`).join("") + `<path d="M18 0V48M0 15H36M0 30H36" stroke="${c}" stroke-width=".7"/>`,
    dots: [...Array(35)].map((_, i) => `<circle cx="${5 + (i % 5) * 6.5}" cy="${5 + Math.floor(i / 5) * 6.5}" r=".8" fill="${c}"/>`).join(""),
    iso: [8, 16, 24, 32, 40].map(y => `<path d="M0 ${y}H36" stroke="${c}" stroke-width=".5"/>`).join("") + [-20, -8, 4, 16, 28].map(x => `<path d="M${x} 48L${x + 28} 0M${x + 28} 48L${x} 0" stroke="${c}" stroke-width=".5"/>`).join(""),
    cornell: `<path d="M10 6V38M0 38H36M0 6H36" stroke="#8EA2C2" stroke-width=".8"/>` + [12, 16, 20, 24, 28, 32].map(y => `<path d="M10 ${y}H34" stroke="${c}" stroke-width=".5"/>`).join(""),
    music: [8, 20, 32].map(y => [0, 2, 4, 6, 8].map(k => `<path d="M3 ${y + k}H33" stroke="${c}" stroke-width=".5"/>`).join("")).join(""),
    blank: "" };
  return `<svg viewBox="0 0 36 48" width="30" height="40" aria-hidden="true"><rect width="36" height="48" rx="2.5" fill="#fff" stroke="rgba(0,0,0,.1)"/>${body[kind] || ""}</svg>`;
}
function tileRow(options, value, preview, onPick) {
  const row = el("div", { class: "tiles" });
  for (const [v, label] of options) {
    const b = el("button", { class: "tile", "aria-pressed": String(v === value), title: label }, el("span", { class: "tile-pv", html: preview(v) }), el("small", { text: label }));
    b.addEventListener("click", () => { row.querySelectorAll(".tile").forEach(t => t.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); onPick(v); });
    row.append(b);
  }
  return row;
}
function setPageTemplate(i, tpl) {
  const p = S.pages[i]; if (!p || p.kind !== "blank" || p.tpl === tpl) return;
  const a = S.pages.slice(); S.pages[i] = Object.assign({}, p, { tpl }); layoutPages(false);
  pushOp({ pages: { a, b: S.pages.slice() } }); refreshPagesPanel(); invalidate();
}

// ---------- shared popover helper ----------
function placePop(pop, anchor) {
  const r = anchor.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  pop.style.top = (r.bottom + 10) + "px";
  pop.style.left = G.clamp(r.right - pr.width, 8, W - pr.width - 8) + "px";
}
function togglePop(id, anchor, build) {
  const pop = $(id);
  if (!pop.hidden) { pop.hidden = true; return null; }
  closePopovers(); pop.innerHTML = ""; build(pop); pop.hidden = false; placePop(pop, anchor);
  return pop;
}

// ---------- bookmarks + going back ----------
const viewHist = []; let lastSettled = null, settleTimer = 0;
const camCopy = () => ({ cx: S.cam.cx, cy: S.cam.cy, z: S.cam.z, r: S.cam.r });
function sameView(a, b) { return Math.abs(Math.log(a.z / b.z)) < 0.25 && Math.hypot(a.cx - b.cx, a.cy - b.cy) * Math.min(a.z, b.z) < Math.min(W, H) * 0.3; }
function pushView(c) {
  c = c || camCopy();
  const top = viewHist[viewHist.length - 1];
  if (top && sameView(top, c)) return;
  viewHist.push(c); if (viewHist.length > 60) viewHist.shift(); updateBackBtn();
}
// remembers big jumps (large zoom changes or long pans) automatically, so you can always go back
function noteCamSettled() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    const c = camCopy();
    if (lastSettled && !sameView(lastSettled, c)) {
      const bigZoom = Math.abs(Math.log(c.z / lastSettled.z)) > Math.log(3);
      const farPan = Math.hypot(c.cx - lastSettled.cx, c.cy - lastSettled.cy) * Math.min(c.z, lastSettled.z) > Math.max(W, H) * 1.5;
      if (bigZoom || farPan) pushView(lastSettled);
    }
    lastSettled = c;
  }, 500);
}
function flyTo(cam, remember = true) { if (remember) pushView(); lastSettled = Object.assign({}, cam); animateCam(cam, 380); }
function goBack() { const v = viewHist.pop(); updateBackBtn(); if (!v) return; lastSettled = v; animateCam(v, 380); }
function updateBackBtn() { const b = $("#eBackView"); if (b) b.hidden = !viewHist.length; }
function fitBox(b, margin = 0.72) {
  const bw = Math.max(b.x1 - b.x0, 1e-9), bh = Math.max(b.y1 - b.y0, 1e-9);
  const z = G.clamp(Math.min(W * margin / bw, (H - 160) * margin / bh), S.mode === "doc" ? DOC_ZMIN : ZMIN, ZMAX);
  return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, z, r: S.cam.r };
}
function openMarks(anchor) { togglePop("#eMarks", anchor, renderMarks); }
// rebuilds the list in place --> called after every add / rename / delete so the change shows right away
function renderMarks(pop) {
  if (!pop) { pop = $("#eMarks"); if (!pop || pop.hidden) return; }
  pop.innerHTML = "";
  const add = iconBtn("plus", "Bookmark this view");
  add.addEventListener("click", e => { e.stopPropagation(); addMark(); });
  pop.append(el("header", { class: "lhead" }, el("h3", { text: "Bookmarks" }), add));
  const list = el("div", { class: "bm-list" });
  if (!S.marks.length) list.append(el("p", { class: "help", text: "Save the current view (position and zoom) with +, then tap it to fly back. Handy when you zoom deep into a canvas." }));
  S.marks.forEach((m, i) => {
    const go = el("button", { class: "bm-go", onclick: () => { closePopovers(); flyTo(m.cam); toast(m.name, 900); } }, el("span", { html: icon("bookmark") }), el("span", { class: "bm-tx" }, el("strong", { text: m.name }), el("small", { text: fmtZoom(m.cam.z) + (m.page ? ` · page ${m.page}` : "") })));
    const more = iconBtn("more", "Bookmark options", { class: "ib sm dim" });
    more.addEventListener("click", e => {
      e.stopPropagation();
      menu(more, [
        { label: "Update to this view", icon: "fit", action: () => { m.cam = camCopy(); markDirty(); renderMarks(); toast("Bookmark updated", 1200); } },
        { label: "Rename", icon: "edit", action: async () => { const v = await promptDialog({ title: "Rename bookmark", value: m.name }); if (v) { m.name = v; markDirty(); renderMarks(); } } },
        "sep",
        { label: "Delete", icon: "trash", danger: true, action: () => { S.marks.splice(i, 1); markDirty(); renderMarks(); } }
      ], { align: "right" });
    });
    list.append(el("div", { class: "bm-row" }, go, more));
  });
  pop.append(list, el("div", { class: "bm-actions" },
    el("button", { class: "btn small", disabled: !viewHist.length, onclick: () => { closePopovers(); goBack(); }, html: icon("backtrack") + "<span>Go back</span>" }),
    el("button", { class: "btn small", onclick: () => { closePopovers(); pushView(); fitView(); }, html: icon("fit") + "<span>Show everything</span>" })));
}
async function addMark() {
  const def = S.mode === "doc" ? `Page ${currentPageIndex() + 1}` : `View ${S.marks.length + 1}`;
  const cam = camCopy(); // grab the view now, before the dialog shows up
  const name = await promptDialog({ title: "Bookmark this view", value: def, ok: "Save" });
  if (!name) return;
  S.marks.push({ id: uid(), name, cam, page: S.mode === "doc" ? currentPageIndex() + 1 : null, created: Date.now() });
  markDirty(); renderMarks(); toast("Bookmarked", 1000);
}

// ---------- focus timer ----------
const timer = Object.assign({ end: 0, left: 25 * 60000, mins: 25, running: false }, lsGet("dp2:timer", {}));
let timerIv = 0, audioCtx = null;
function timerLeft() { return timer.running ? Math.max(0, timer.end - Date.now()) : timer.left; }
const mmss = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function timerSave() { lsSet("dp2:timer", timer); }
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.28, 0.56].forEach((t, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = [660, 880, 990][i]; o.type = "sine"; o.connect(g); g.connect(audioCtx.destination);
      const at = audioCtx.currentTime + t; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.25, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      o.start(at); o.stop(at + 0.55);
    });
  } catch (_) {}
}
function timerTick() {
  const chip = $("#eTimerChip"), left = timerLeft();
  if (chip) { chip.hidden = !timer.running && left === timer.mins * 60000; chip.querySelector("span").textContent = mmss(left); chip.classList.toggle("paused", !timer.running); }
  const big = $("#tmBig"); if (big) big.textContent = mmss(left);
  if (timer.running && left <= 0) {
    timer.running = false; timer.left = timer.mins * 60000; timerSave(); clearInterval(timerIv); timerIv = 0;
    chime(); toast(timer.mins >= 20 ? "Focus session done. Take a 5 minute break." : "Break's over. Back to it!", 6000);
    if (chip) chip.hidden = true;
    renderTimerPop();
  }
}
function timerStart() {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume && audioCtx.resume(); } catch (_) {}
  if (!timer.running) { timer.end = Date.now() + timer.left; timer.running = true; timerSave(); }
  if (!timerIv) timerIv = setInterval(timerTick, 500);
  timerTick();
}
function timerPause() { if (!timer.running) return; timer.left = Math.max(0, timer.end - Date.now()); timer.running = false; timerSave(); timerTick(); }
function timerSet(mins) { timer.mins = mins; timer.left = mins * 60000; timer.running = false; timerSave(); timerTick(); }
function renderTimerPop() {
  const pop = $("#eTimer"); if (!pop || pop.hidden) return;
  pop.innerHTML = "";
  pop.append(el("h3", { text: "Focus timer" }), el("div", { id: "tmBig", class: "tm-big", text: mmss(timerLeft()) }));
  const presets = el("div", { class: "tm-presets" });
  for (const [m, label] of [[25, "Focus 25"], [50, "Focus 50"], [5, "Break 5"], [15, "Break 15"]]) presets.append(el("button", { class: "chip", "aria-pressed": String(timer.mins === m), text: label, onclick: () => { timerSet(m); renderTimerPop(); } }));
  pop.append(presets, el("div", { class: "tm-actions" },
    el("button", { class: "btn primary", text: timer.running ? "Pause" : (timerLeft() < timer.mins * 60000 ? "Resume" : "Start"), onclick: () => { timer.running ? timerPause() : timerStart(); renderTimerPop(); } }),
    el("button", { class: "btn", text: "Reset", onclick: () => { timerSet(timer.mins); renderTimerPop(); } })),
    el("p", { class: "help", text: "Plays a chime when time's up. Keeps running while you switch notebooks." }));
}
function openTimer(anchor) { togglePop("#eTimer", anchor, () => {}); renderTimerPop(); }

// ---------- undo history ----------
function describeOp(op) {
  const kinds = items => { const c = {}; for (const it of items) { const k = it.t === "s" ? (it.pen === "hl" ? "highlight" : "stroke") : { sh: "shape", tx: "text", mx: "math block", gr: "graph", im: "picture", pdf: "PDF page", tp: "tape", nt: "sticky note", cc: "circuit part" }[it.t] || "item"; c[k] = (c[k] || 0) + 1; } return Object.entries(c).map(([k, n]) => n === 1 ? `${k}` : `${n} ${k === "highlight" ? "highlights" : k + "s"}`).join(", "); };
  if (op.pages) return op.removed && op.removed.length ? "Deleted a page" : op.xf && op.xf.length ? "Rotated a page" : "Changed pages";
  if (op.layers) return "Deleted a layer";
  if (op.added.length && op.removed.length) return "Erased part of " + kinds(op.removed);
  if (op.added.length) return (op.added.length > 1 && op.added.every(i => i.t === "pdf") ? "Added " : op.added[0].t === "s" ? "Drew " : "Added ") + kinds(op.added);
  if (op.removed.length) return (op.removed.every(i => i.t === "s" || i.t === "sh") ? "Erased " : "Deleted ") + kinds(op.removed);
  if (op.xf && op.xf.length) {
    const x = op.xf[0], a = x.a, b = x.b, what = kinds(op.xf.map(q => q.it));
    if (a.text !== b.text) return "Edited " + what;
    if (JSON.stringify(a.lines) !== JSON.stringify(b.lines)) return "Edited math";
    if (JSON.stringify(a.rows) !== JSON.stringify(b.rows) || JSON.stringify(a.view) !== JSON.stringify(b.view)) return "Edited graph";
    if (a.open !== b.open) return b.open ? "Lifted tape" : "Covered with tape";
    if (a.col !== b.col) return "Recoloured " + what;
    if (a.ly !== b.ly) return "Moved " + what + " to another layer";
    if (a.z !== b.z) return "Brought " + what + " to front";
    if (a.u !== b.u) return "Resized " + what;
    if (a.rot !== b.rot) return "Rotated " + what;
    return "Moved " + what;
  }
  return "Change";
}
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
function openHistory(anchor) {
  const pop = togglePop("#eHist", anchor, () => {}); if (!pop) return;
  renderHistory();
}
function renderHistory() {
  const pop = $("#eHist"); if (!pop || pop.hidden) return;
  pop.innerHTML = "";
  pop.append(el("h3", { text: "Undo history" }));
  const list = el("div", { class: "hist-list" });
  const row = (label, sub, cls, fn) => list.append(el("button", { class: "hist-row " + cls, onclick: fn }, el("strong", { text: label }), el("small", { text: sub })));
  // redo entries (not applied yet), the most distant one first
  for (let i = 0; i < S.redo.length; i++) { const op = S.redo[i], steps = S.redo.length - i; row(op.label || describeOp(op), "undone · tap to redo", "undone", () => { for (let k = 0; k < steps; k++) redo(); renderHistory(); }); }
  list.append(el("div", { class: "hist-now", text: "You are here" }));
  for (let i = S.undo.length - 1; i >= 0; i--) { const op = S.undo[i], steps = S.undo.length - 1 - i; row(op.label || describeOp(op), (op.time ? ago(op.time) : "") + (steps ? ` · tap to go back ${steps} step${steps === 1 ? "" : "s"}` : ""), "done", () => { for (let k = 0; k < steps; k++) undo(); renderHistory(); }); }
  row("Opened this file", S.undo.length ? `tap to undo all ${S.undo.length} changes` : "no changes yet", "start", () => { while (S.undo.length) undo(); renderHistory(); });
  pop.append(list, el("p", { class: "help", text: "Tap any step to jump back (or forward) to right after it. History resets when you close the file." }));
}

// ---------- practice problems ----------
function practiceFrom(it) {
  const line = it.lines.find(l => l.trim());
  const v = line && MX.makeVariant(line, S.mathScope);
  if (!v) { toast("Couldn't make a practice version of this one. Practice works best on equations and calculations."); return; }
  if (mathEd) closeMath();
  const b = wbox(it), u = 1 / S.cam.z;
  const nb = { id: uid(), t: "mx", lines: [v.line, ""], size: it.size, col: it.col, check: true, practice: { answer: v.answer, shown: false }, ox: b.x0 + 10 * u, oy: b.y1 + 40 * u, u, rot: -S.cam.r };
  addItems([nb]); recomputeMath(true);
  openMath(nb);
  toast("Practice problem: solve it step by step below. Each step is checked.", 3500);
}
function applyPractice(res) {
  for (const it of S.list) {
    if (it.t !== "mx" || !it.practice) continue;
    const r = res.get(it.id); if (!r) continue;
    const i = it.lines.findIndex(l => l.trim()); if (i < 0 || !r[i]) continue;
    r[i] = it.practice.shown ? { show: "answer: " + (it.practice.answer || "?"), cls: "note" } : { show: "practice: solve it below", cls: "note" };
  }
}

// ---------- flashcards ----------
let cardDraft = null;
async function selectionPNG() {
  const its = selectedItems(); if (!its.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of its) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
  const pad = Math.max(x1 - x0, y1 - y0) * 0.06; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const bw = x1 - x0, bh = y1 - y0, k = Math.min(1100 / Math.max(bw, bh), Math.max(S.cam.z * 2, 500 / Math.max(bw, bh)));
  const v = { cam: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, z: k, r: 0 }, W: Math.round(bw * k), H: Math.round(bh * k), dpr: 1 };
  const over = await pdfOverrides(v), ids = new Set(its.map(i => i.id));
  const c = document.createElement("canvas"); c.width = v.W; c.height = v.H;
  renderScene(c.getContext("2d"), v, { plain: true, pages: false, filter: it => ids.has(it.id), pdfOverride: kk => over.get(kk) });
  const blob = await new Promise(r => c.toBlob(r, "image/png"));
  const id = db.uid("b");
  await db.put("blobs", { id, data: await blob.arrayBuffer(), type: "image/png", name: "flashcard" });
  return id;
}
async function startCard() {
  if (!S.sel.size) return;
  const front = await selectionPNG(); if (!front) return;
  cardDraft = { front }; S.sel.clear(); invalidate();
  $("#cardBar").hidden = false; setTool("lasso", true);
}
async function finishCard(withAnswer) {
  if (!cardDraft) return;
  let back = null;
  if (withAnswer) { if (!S.sel.size) { toast("Select the answer first (draw a loop around it), then tap Use as answer."); return; } back = await selectionPNG(); }
  await STUDY.addCard(node.id, cardDraft.front, back);
  cardDraft = null; $("#cardBar").hidden = true; S.sel.clear(); invalidate();
  const n = (await STUDY.cardsFor(node.id)).length;
  toast(`Flashcard added · ${n} in this notebook`, 2200);
}
function cancelCard() { cardDraft = null; $("#cardBar").hidden = true; }
async function studyHere() {
  const due = await STUDY.dueCards(node.id);
  if (!due.length) { const all = (await STUDY.cardsFor(node.id)).length; toast(all ? "No cards due right now. Come back later." : "No flashcards yet. Lasso something, then tap Flashcard."); return; }
  STUDY.review(due, new Map([[node.id, node.name]]));
}

// ---------- circuit tool ----------
function nextPartLabel(kind) {
  if (kind === "input" || kind === "output") { const used = new Set(S.list.filter(i => i.t === "cc" && i.kind === kind).map(i => i.label)); return (kind === "input" ? "ABCDEFGH".split("") : ["Y", "Z", "X", "W", "F"]).find(l => !used.has(l)) || ""; }
  const p = CIR.prefixOf(kind); if (!p || !prefs.partLabels) return "";
  let n = 0; for (const it of S.list) if (it.t === "cc" && it.label && it.label.startsWith(p) && /^\D+\d+$/.test(it.label)) n = Math.max(n, parseInt(it.label.slice(p.length), 10) || 0);
  return p + (n + 1);
}
function makePart(frame, lx, ly, id, exact) {
  const kind = prefs.part || "resistor";
  let len = Math.hypot(lx, ly), ang = Math.atan2(ly, lx);
  const q = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4); if (!exact && Math.abs(ang - q) < 0.14) ang = q;
  let pts;
  if (kind === "wire") pts = Math.abs(Math.sin(2 * ang)) < 0.05 ? [0, 0, Math.cos(ang) * len, Math.sin(ang) * len] : [0, 0, lx, 0, lx, ly];
  else pts = [0, 0, Math.cos(ang) * len, Math.sin(ang) * len];
  return { id: id || uid(), t: "cc", kind, pts, col: prefs.color.circuit || INK[0], sw: SIZES.shape[prefs.size.shape], label: "", ox: frame.ox, oy: frame.oy, u: frame.u, rot: frame.rot };
}

// ---------- circuits: snapping to connection points, values, solving, truth tables from gates ----------
function connPoints(skipId) {
  const out = [];
  for (const it of S.list) if (it.t === "cc" && it.id !== skipId) for (const p of CIR.ports(it)) out.push(G.toWorldPt(it, p.x, p.y));
  return out;
}
function snapConn(wx, wy, skipId) {
  let best = null, bd = 16 / S.cam.z;
  for (const p of connPoints(skipId)) { const d = Math.hypot(p.x - wx, p.y - wy); if (d < bd) { bd = d; best = p; } }
  return best;
}
// every connection point becomes a node; points that touch (or sit on a wire) are the same node
function buildNets(items) {
  const pts = [];
  for (const it of items) for (const p of CIR.ports(it)) { const w = G.toWorldPt(it, p.x, p.y); pts.push({ it, role: p.role, i: p.i, x: w.x, y: w.y }); }
  const par = pts.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, uni = (a, b) => { if (a >= 0 && b >= 0) par[find(a)] = find(b); };
  const tol = it => 14 * it.u;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < Math.max(tol(pts[i].it), tol(pts[j].it))) uni(i, j);
  for (const w of items.filter(it => it.kind === "wire")) {
    const ends = []; pts.forEach((p, i) => { if (p.it === w) ends.push(i); }); uni(ends[0], ends[1]);
    const P = w.pts, segs = [];
    for (let k = 0; k + 3 < P.length; k += 2) segs.push([G.toWorldPt(w, P[k], P[k + 1]), G.toWorldPt(w, P[k + 2], P[k + 3])]);
    pts.forEach((p, i) => { if (p.it === w) return; for (const [a, b] of segs) if (Math.sqrt(G.segDist2(p.x, p.y, a.x, a.y, b.x, b.y)) < tol(w)) uni(i, ends[0]); });
  }
  const idx = (it, role, n) => pts.findIndex(p => p.it === it && p.role === role && (n == null || p.i === n));
  return { node: (it, role, n) => { const k = idx(it, role, n); return k < 0 ? null : find(k); }, join: (it, r1, r2) => uni(idx(it, r1), idx(it, r2)) };
}
const SOLVABLE = ["resistor", "vsource", "battery", "isource", "acsource"];
function circuitSel() { return selectedItems().filter(it => it.t === "cc" && !CIR.LOGIC.includes(it.kind)); }
function valuesDialog(items, intro) {
  const list = items.filter(it => CIR.UNIT[it.kind]);
  if (!list.length) { toast("Nothing here takes a value (resistors, sources, capacitors, inductors do)"); return Promise.resolve(false); }
  const names = { resistor: "Resistor", capacitor: "Capacitor", inductor: "Inductor", vsource: "Voltage source", acsource: "AC source", battery: "Battery", isource: "Current source" };
  const hint = { resistor: "e.g. 4.7k", capacitor: "e.g. 10u", inductor: "e.g. 2m", vsource: "e.g. 9", acsource: "e.g. 5", battery: "e.g. 1.5", isource: "e.g. 2m" };
  return modal((box, done) => {
    const inputs = list.map(it => el("input", { class: "field", value: it.valText || (it.value != null ? CIR.valueText(it) : ""), placeholder: hint[it.kind], autocomplete: "off", autocapitalize: "off", inputmode: "text" }));
    const save = () => {
      const vals = []; let bad = false;
      inputs.forEach((inp, i) => { const t = inp.value.trim(), v = t ? ENG.parseValue(t) : null; inp.classList.toggle("bad", !!t && v == null); if (t && v == null) bad = true; vals.push([t, v]); });
      if (bad) return;
      const xf = list.map(it => ({ it, a: snap(it) }));
      list.forEach((it, i) => { const [t, v] = vals[i]; if (v == null) { delete it.value; delete it.valText; } else { it.value = v; it.valText = t; } delete it.result; invalidateShape(it); });
      xf.forEach(x => { x.b = snap(x.it); }); pushOp({ xf }); invalidate();
      done(true);
    };
    box.append(el("h2", { text: "Component values" }), el("p", { class: "help-text", text: (intro ? intro + ". " : "") + "Use k, M, m, u, n, p for prefixes (4.7k = 4700 Ω, 2m = 0.002 A)." }),
      el("div", { class: "vals" }, ...list.map((it, i) => el("label", { class: "val-row" }, el("span", {}, el("strong", { text: it.label || "—" }), el("small", { text: names[it.kind] })), inputs[i], el("em", { text: CIR.UNIT[it.kind] })))),
      el("div", { class: "actions" }, el("button", { class: "btn", text: "Cancel", onclick: () => done(false) }), el("button", { class: "btn primary", text: "Save", onclick: save })));
    setTimeout(() => { const f = inputs.find(i => !i.value) || inputs[0]; f && f.focus(); }, 60);
  });
}
async function solveDrawn() {
  let items = circuitSel();
  if (!items.some(it => SOLVABLE.includes(it.kind))) { toast("Select a circuit with resistors and a source (lasso around it) first"); return; }
  if (items.some(it => SOLVABLE.includes(it.kind) && it.value == null) && !(await valuesDialog(items, "Add the values first"))) return;
  if (items.some(it => SOLVABLE.includes(it.kind) && it.value == null)) { toast("Every resistor and source needs a value"); return; }
  const nets = buildNets(items);
  items.filter(it => it.kind === "inductor").forEach(it => nets.join(it, "a", "b"));
  const parts = [], notes = []; let ground = null;
  for (const it of items) {
    const a = nets.node(it, "a"), b = nets.node(it, "b"), base = { id: it.id, kind: it.kind, label: it.label, value: it.value, a, b };
    switch (it.kind) {
      case "resistor": if (!(it.value > 0)) { toast(`${it.label || "A resistor"} needs a value above 0`); return; } parts.push(base); break;
      case "vsource": case "acsource": parts.push(Object.assign(base, { pos: b, neg: a })); break;
      case "battery": parts.push(Object.assign(base, { pos: a, neg: b })); break;
      case "isource": parts.push(base); break;
      case "ground": ground = a; break;
      case "capacitor": notes.push(`${it.label || "Capacitor"}: an open circuit in DC (no current)`); break;
      case "inductor": notes.push(`${it.label || "Inductor"}: a plain wire in DC`); break;
      case "switch": notes.push(`${it.label || "Switch"}: drawn open, so no current flows through it`); break;
      case "diode": case "led": notes.push(`${it.label || "Diode"}: diodes aren't linear, so it's left out (treated as open)`); break;
    }
  }
  const names = new Map(); let k = 1;
  if (ground != null) names.set(ground, "0");
  for (const p of parts) for (const n of [p.a, p.b]) if (!names.has(n)) names.set(n, String(k++));
  const R = ENG.solveCircuit(parts, names, ground);
  if (notes.length) R.steps.splice(Math.max(1, R.steps.length - 1), 0, { title: "Parts that work differently in DC", text: notes.join("\n") });
  if (ground == null && R.ok) R.steps.splice(1, 0, { title: "No ground symbol, so the − end of the first source is 0 V", text: "Add a ground part to choose a different reference." });
  showSolveResult(R, items);
}
function showSolveResult(R, items) {
  const had = items.some(it => it.result);
  modal((box, done) => {
    const apply = on => {
      const xf = items.map(it => ({ it, a: snap(it) }));
      for (const it of items) { const r = on && R.results && R.results.find(x => x.id === it.id); if (r) it.result = r.text; else delete it.result; invalidateShape(it); }
      xf.forEach(x => { x.b = snap(x.it); }); pushOp({ xf }); invalidate(); done();
    };
    box.classList.add("wide");
    box.append(el("h2", { text: R.ok ? "Circuit solved" : "Couldn't solve this circuit" }), el("div", { class: "solve-steps" }, renderSteps(R.steps)),
      el("div", { class: "actions" },
        had ? el("button", { class: "btn", text: "Clear from drawing", onclick: () => apply(false) }) : null,
        el("button", { class: "btn", text: "Edit values", onclick: async () => { done(); if (await valuesDialog(items)) solveDrawn(); } }),
        R.ok ? el("button", { class: "btn primary", text: "Show on drawing", onclick: () => apply(true) }) : el("button", { class: "btn primary", text: "Close", onclick: () => done() })));
  });
}
function truthFromGates() {
  const items = selectedItems().filter(it => it.t === "cc" && (CIR.LOGIC.includes(it.kind) || it.kind === "wire"));
  const ins = items.filter(it => it.kind === "input"), outs = items.filter(it => it.kind === "output"), gates = items.filter(it => CIR.GATES.includes(it.kind));
  if (!ins.length || !outs.length || !gates.length) { toast("Select gates with logic inputs (A, B…) and an output (Y), joined by wires"); return; }
  const nets = buildNets(items), driver = new Map();
  for (const it of ins) driver.set(nets.node(it, "src"), { v: it.label || "?" });
  for (const g of gates) { const n = nets.node(g, "out"); if (driver.has(n)) { toast("Two outputs are wired together"); return; } driver.set(n, { g }); }
  const vars = [...new Set(ins.map(i => i.label || "?"))].sort();
  const OPS = { not: a => (a ? 0 : 1), and: (a, b) => a & b, or: (a, b) => a | b, xor: (a, b) => a ^ b, nand: (a, b) => ((a & b) ? 0 : 1), nor: (a, b) => ((a | b) ? 0 : 1), xnor: (a, b) => ((a ^ b) ? 0 : 1) };
  const val = (n, env, seen) => {
    const d = driver.get(n);
    if (!d) throw new Error("A gate input or the output isn't connected to anything");
    if (d.v) return env[d.v];
    if (seen.has(n)) throw new Error("The gates loop back on themselves");
    seen.add(n);
    const g = d.g, ins2 = g.kind === "not" ? [val(nets.node(g, "in", 0), env, seen)] : [0, 1].map(i => val(nets.node(g, "in", i), env, seen));
    seen.delete(n);
    return OPS[g.kind](...ins2);
  };
  let results;
  try { results = outs.map(o => { const n = nets.node(o, "sink"); return ENG.truthFromFn(vars, m => { const env = {}; vars.forEach((v, i) => { env[v] = (m >> (vars.length - 1 - i)) & 1; }); return val(n, env, new Set()); }, o.label || "Y"); }); }
  catch (e) { toast(e.message); return; }
  modal((box, done) => {
    box.classList.add("wide");
    box.append(el("h2", { text: "Truth table" }), ...results.map(r => el("div", { class: "solve-steps" }, el("p", { class: "solve-head", text: r.show }), renderSteps(r.steps))),
      el("div", { class: "actions" }, el("button", { class: "btn", text: "Add to a math block", onclick: () => { done(); const b = selBox(items); const it = { id: uid(), t: "mx", lines: results.map(r => `truth ${r.show}`), size: 22, col: INK[0], check: true, ox: b.x0, oy: b.y1 + 30 / S.cam.z, u: 1 / S.cam.z, rot: -S.cam.r }; addItems([it]); recomputeMath(true); } }),
        el("button", { class: "btn primary", text: "Close", onclick: () => done() })));
  });
}
function selBox(items) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const it of items) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); } return { x0, y0, x1, y1 }; }

// ---------- handwritten math --> math block ----------
// renders some items to a white PNG (used to send handwriting to the AI service)
function itemsPNG(items, maxSide = 1400) {
  const b = selBox(items), bw = Math.max(b.x1 - b.x0, 1e-9), bh = Math.max(b.y1 - b.y0, 1e-9), pad = 0.08 * Math.max(bw, bh);
  const k = Math.min(maxSide / (Math.max(bw, bh) + pad * 2), 4 / Math.min(...items.map(i => i.u)));
  const v = { cam: { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, z: k, r: 0 }, W: Math.max(32, Math.round((bw + pad * 2) * k)), H: Math.max(32, Math.round((bh + pad * 2) * k)), dpr: 1 };
  const ids = new Set(items.map(i => i.id)), cv2 = document.createElement("canvas"); cv2.width = v.W; cv2.height = v.H;
  const x = cv2.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, v.W, v.H);
  const savedTone = S.bg.tone; S.bg.tone = "white";
  try { renderScene(x, v, { transparent: true, pages: false, filter: it => ids.has(it.id) }); } finally { S.bg.tone = savedTone; }
  const out = document.createElement("canvas"); out.width = v.W; out.height = v.H; const o = out.getContext("2d"); o.fillStyle = "#fff"; o.fillRect(0, 0, v.W, v.H); o.drawImage(cv2, 0, 0);
  return out.toDataURL("image/png");
}
const overlapX = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
const isBar = (b, med) => { const w = b.x1 - b.x0, h = b.y1 - b.y0; return w > 1.3 * med && h < 0.28 * w; };
// free reader --> Google's handwriting recognizer reads the symbols, then the layout (powers, fractions) comes from where they sit
async function readMathStrokes(strokes) {
  const B = strokes.map(it => ({ it, b: wbox(it) })).sort((p, q) => p.b.y0 - q.b.y0);
  const hs = B.map(x => x.b.y1 - x.b.y0).sort((a, b) => a - b), med = Math.max(hs[Math.floor(hs.length / 2)] || 1, 1e-9);
  // split into lines where there's a clear vertical gap
  const lines = []; let cur = [], bottom = -Infinity;
  for (const x of B) { if (cur.length && x.b.y0 > bottom + med * 0.7) { lines.push(cur); cur = []; bottom = -Infinity; } cur.push(x); bottom = Math.max(bottom, x.b.y1); }
  if (cur.length) lines.push(cur);
  const out = [];
  for (const L of lines) out.push(await readMathGroup(L, med));
  return out;
}
async function readMathGroup(B, med0) {
  if (!B.length) return "";
  const hs = B.filter(x => !isBar(x.b, med0)).map(x => x.b.y1 - x.b.y0).sort((a, b) => a - b), med = Math.max(hs[Math.floor(hs.length / 2)] || med0, 1e-9);
  // a fraction bar: a long flat stroke with writing above and below it
  const bars = B.filter(x => isBar(x.b, med)).sort((p, q) => (q.b.x1 - q.b.x0) - (p.b.x1 - p.b.x0));
  for (const bar of bars) {
    const inSpan = y => y !== bar && overlapX(y.b, bar.b) > 0.5 * Math.min(y.b.x1 - y.b.x0, bar.b.x1 - bar.b.x0) && !isBar(y.b, med);
    const above = B.filter(y => inSpan(y) && (y.b.y0 + y.b.y1) / 2 < bar.b.y0), below = B.filter(y => inSpan(y) && (y.b.y0 + y.b.y1) / 2 > bar.b.y1);
    if (!above.length || !below.length) continue;
    const used = new Set([bar, ...above, ...below]);
    const left = B.filter(y => !used.has(y) && y.b.x1 <= bar.b.x0 + med * 0.2), right = B.filter(y => !used.has(y) && !left.includes(y));
    const [l, n, d, r] = await Promise.all([readMathGroup(left, med), readMathGroup(above, med), readMathGroup(below, med), readMathGroup(right, med)]);
    return `${l}(${n})/(${d})${r}`;
  }
  // symbols = strokes that overlap side to side (the two strokes of x, +, =, the dot of an i)
  const xs = B.slice().sort((p, q) => p.b.x0 - q.b.x0), syms = [];
  for (const x of xs) {
    const last = syms[syms.length - 1];
    if (last && overlapX(last.b, x.b) > 0.3 * Math.min(last.b.x1 - last.b.x0, x.b.x1 - x.b.x0, med)) { last.items.push(x.it); last.b = { x0: Math.min(last.b.x0, x.b.x0), y0: Math.min(last.b.y0, x.b.y0), x1: Math.max(last.b.x1, x.b.x1), y1: Math.max(last.b.y1, x.b.y1) }; }
    else syms.push({ items: [x.it], b: Object.assign({}, x.b) });
  }
  const order = it => S.list.indexOf(it);
  const cands = await googleRead([xs.map(x => x.it).sort((a, b) => order(a) - order(b)), ...syms.map(s => s.items.sort((a, b) => order(a) - order(b)))]);
  const whole = ((cands[0] || [])[0] || "").replace(/\s+/g, "");
  const pick = list => (list || []).find(c => c.length === 1) || (list || [])[0] || "?";
  const chars = [...whole].length === syms.length ? [...whole] : syms.map((s, i) => pick(cands[i + 1]));
  const MAP = { "×": "x", "X": "x", "÷": "/", "−": "-", "–": "-", "·": "*", "•": "*", "∙": "*" };
  const fix = (ch, i) => { ch = MAP[ch] || ch; const near = j => /\d/.test(chars[j] || ""); if (/^[oO]$/.test(ch) && (near(i - 1) || near(i + 1))) return "0"; if (/^[lI|]$/.test(ch) && (near(i - 1) || near(i + 1))) return "1"; return ch; };
  // raised and smaller than the symbol before it --> an exponent
  let s = "", ref = null, inSup = false;
  syms.forEach((sy, i) => {
    const ch = fix(chars[i] || "?", i), h = sy.b.y1 - sy.b.y0, cy = (sy.b.y0 + sy.b.y1) / 2;
    const sup = ref && /[\w)]/.test(ch) && h < 0.8 * (ref.y1 - ref.y0) && cy < ref.y0 + 0.32 * (ref.y1 - ref.y0);
    if (sup && !inSup) { s += "^("; inSup = true; } else if (!sup && inSup) { s += ")"; inSup = false; }
    s += ch;
    if (!sup && h > 0.45 * med) ref = sy.b;
  });
  if (inSup) s += ")";
  return s;
}
async function strokesToMath() {
  const strokes = selectedItems().filter(it => it.t === "s" && it.pen !== "hl");
  if (!strokes.length) return;
  if (!navigator.onLine) { toast("Reading handwriting needs internet."); return; }
  toast("Reading your math…", 1600);
  let lines, tex;
  try {
    if (aiReady()) { tex = parsePhotoLatex(await callVision(PHOTO_PROMPT, itemsPNG(strokes))); lines = tex.map(latexToText); }
    else { lines = await readMathStrokes(strokes); tex = lines.map(() => null); }
  } catch (e) { toast("Couldn't read it: " + (e.message || e)); return; }
  if (!lines.length || !lines.some(l => l.trim())) { toast("Couldn't find math in that writing."); return; }
  const b = selBox(strokes), lineH = (b.y1 - b.y0) / lines.length, size = 24;
  const u = G.clamp(lineH / (size * 1.5), 0.6 / S.cam.z, 3 / S.cam.z);
  const it = { id: uid(), t: "mx", lines, tex, size, col: strokes[0].col || INK[0], check: true, ox: b.x0, oy: b.y0, u, rot: 0, ly: strokes[0].ly || S.activeLayer };
  assignPage(it);
  for (const st of strokes) removeItem(st);
  insertItem(it); pushOp({ added: [it], removed: strokes });
  S.sel.clear(); recomputeMath(true); invalidate();
  openMath(it);
  if (mathEd) { it.lines.forEach((l, i) => { if (l.trim()) mathEd.open.add(i); }); refreshMathPanel(); }
  if (!aiReady()) toast("Read with the free reader. Check it, and fix anything it got wrong.", 2600);
}
// ---------- lecture recording --> audio saved with the file, every stroke remembers when it was written ----------
let rec = null, recTick = 0, replay = null;
const mmssLong = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
function updateRecBtn() {
  const b = $("#eRec"); if (!b) return;
  b.classList.toggle("on", !!rec);
  b.querySelector("span").textContent = rec ? mmssLong(Date.now() - rec.start) : "";
  b.setAttribute("aria-label", rec ? "Stop recording" : "Record audio");
}
async function toggleRecord() {
  if (rec) { await stopRecord(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast("Recording isn't supported in this browser."); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } }); }
  catch (_) { toast("Driftpad needs the microphone to record. Allow it in the iPad's Settings for Safari (or this app), then try again.", 4500); return; }
  const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
  let mr; try { mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 64000 } : undefined); } catch (_) { mr = new MediaRecorder(stream); }
  const r = rec = { mr, chunks: [], id: uid(), start: Date.now(), stream, type: mr.mimeType || type || "audio/mp4" };
  mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); }; // the last piece arrives after stop() --> keep it on this recording, not on "rec"
  mr.start(2000);
  recTick = setInterval(updateRecBtn, 500); updateRecBtn();
  toast("Recording. Everything you write now is linked to the audio.", 2200);
}
async function stopRecord(quiet) {
  const r = rec; if (!r) return; rec = null; clearInterval(recTick); updateRecBtn();
  await new Promise(res => { r.mr.addEventListener("stop", res, { once: true }); try { r.mr.stop(); } catch (_) { res(); } });
  r.stream.getTracks().forEach(t => t.stop());
  const blob = new Blob(r.chunks, { type: r.type.split(";")[0] });
  if (!blob.size) { if (!quiet) toast("Nothing was recorded."); return; }
  const bid = db.uid("b");
  await db.put("blobs", { id: bid, type: blob.type, name: "recording", data: await blob.arrayBuffer() });
  S.recs.push({ id: r.id, blob: bid, start: r.start, dur: Date.now() - r.start, name: `Recording ${S.recs.length + 1}` });
  S.dirty = true; saveNow();
  if (!quiet) toast("Recording saved. Tap ▶ next to the record button to play it back with your notes.", 3000);
  updateRecList();
}
function updateRecList() { const b = $("#eRecList"); if (b) b.hidden = !S.recs.length; }
function openRecList(anchor) {
  togglePop("#eRecs", anchor, pop => {
    pop.append(el("h3", { text: "Recordings" }));
    const list = el("div", { class: "bm-list" });
    if (!S.recs.length) list.append(el("p", { class: "help", text: "Tap the microphone to record a lecture. Every stroke you write while recording is linked to that moment." }));
    S.recs.forEach((r, i) => {
      const go = el("button", { class: "bm-go", onclick: () => { closePopovers(); playRec(r); } }, el("span", { html: "▶" }), el("span", { class: "bm-tx" }, el("strong", { text: r.name }), el("small", { text: `${new Date(r.start).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${mmssLong(r.dur)}` })));
      const more = iconBtn("more", "Recording options", { class: "ib sm dim" });
      more.addEventListener("click", e => {
        e.stopPropagation();
        menu(more, [
          { label: "Rename", icon: "edit", action: async () => { const v = await promptDialog({ title: "Rename recording", value: r.name }); if (v) { r.name = v; markDirty(); } } },
          { label: "Save audio file", icon: "download", action: async () => { const rec2 = await db.get("blobs", r.blob); if (rec2) shareFiles([new File([rec2.data], safeName(r.name) + (rec2.type.includes("mp4") ? ".m4a" : ".webm"), { type: rec2.type })]); } },
          "sep",
          { label: "Delete", icon: "trash", danger: true, action: async () => { if (!(await confirmDialog({ title: "Delete this recording?", body: "The audio is removed. Your notes stay.", ok: "Delete", danger: true }))) return; if (replay && replay.r === r) closeReplay(); S.recs.splice(i, 1); for (const it of S.list) if (it.rec === r.id) { delete it.rec; delete it.rt; } markDirty(); updateRecList(); } }
        ], { align: "right" });
      });
      list.append(el("div", { class: "bm-row" }, go, more));
    });
    pop.append(list);
  });
}
async function playRec(r) {
  closeReplay();
  const b = await db.get("blobs", r.blob); if (!b) { toast("That audio is missing."); return; }
  const url = URL.createObjectURL(new Blob([b.data], { type: b.type || "audio/mp4" })), audio = new Audio(url);
  replay = { r, audio, url, t: 0, fade: true, raf: 0 };
  const bar = $("#ePlayer"); bar.hidden = false;
  const play = $("#plPlay"), rng = $("#plRange"), time = $("#plTime");
  const durS = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : r.dur / 1000); // some browsers report no length for fresh recordings
  const sync = () => { if (!replay) return; replay.t = audio.currentTime * 1000; rng.value = String(audio.currentTime / durS() * 1000); time.textContent = `${mmssLong(replay.t)} / ${mmssLong(durS() * 1000)}`; play.innerHTML = audio.paused ? "▶" : "❚❚"; if (replay.fade) invalidate(); };
  const loop = () => { sync(); if (replay && !audio.paused) replay.raf = requestAnimationFrame(loop); };
  audio.addEventListener("play", () => { cancelAnimationFrame(replay.raf); loop(); });
  audio.addEventListener("pause", sync); audio.addEventListener("ended", sync); audio.addEventListener("loadedmetadata", sync);
  play.onclick = () => { audio.paused ? audio.play() : audio.pause(); };
  rng.oninput = () => { audio.currentTime = +rng.value / 1000 * durS(); sync(); };
  $("#plBack").onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 10); sync(); };
  $("#plFwd").onclick = () => { audio.currentTime = audio.currentTime + 10; sync(); };
  $("#plFade").onclick = e => { replay.fade = !replay.fade; e.currentTarget.setAttribute("aria-pressed", String(replay.fade)); invalidate(); };
  $("#plFade").setAttribute("aria-pressed", "true");
  $("#plClose").onclick = closeReplay;
  $("#plName").textContent = r.name;
  sync(); audio.play().catch(() => {});
  toast("Strokes light up as they were written. Tap any stroke with your finger to jump to that moment.", 3500);
}
function closeReplay() {
  if (!replay) return;
  cancelAnimationFrame(replay.raf); replay.audio.pause(); URL.revokeObjectURL(replay.url); replay = null;
  $("#ePlayer").hidden = true; invalidate();
}
// strokes written later than the playback point are faded out
const replayAlpha = it => (replay && replay.fade && it.rec === replay.r.id && it.rt > replay.t ? 0.13 : 1);
// tapping a stroke during playback jumps the audio to when it was written
function replaySeekAt(wx, wy) {
  if (!replay) return false;
  let hit = null;
  for (const it of S.list) if (it.rec === replay.r.id && G.hitItem(it, wx, wy, 10 / S.cam.z, measure, pathFor)) hit = it;
  if (!hit) return false;
  replay.audio.currentTime = Math.max(0, hit.rt / 1000 - 1.5); if (replay.audio.paused) replay.audio.play().catch(() => {});
  return true;
}

// ---------- search (typed text, math, sticky notes, PDF text, handwriting) ----------
const pdfTextCache = new Map();
async function pdfText(blob, page) {
  const key = blob + ":" + page;
  if (S.pdfText[key] != null) return S.pdfText[key];
  if (pdfTextCache.has(key)) return pdfTextCache.get(key);
  try {
    const pdf = await pdfm.loadDoc(blob), pg = await pdf.getPage(page + 1), tc = await pg.getTextContent();
    const t = tc.items.map(i => i.str).join(" ").replace(/\s+/g, " ").trim();
    pdfTextCache.set(key, t); S.pdfText[key] = t; S.dirtyText = true; return t;
  } catch (_) { return ""; }
}
function textIndex() {
  const parts = [];
  for (const it of S.list) { if (it.t === "tx" || it.t === "nt") parts.push(it.text); else if (it.t === "mx") parts.push(it.lines.join(" ")); else if (it.t === "cc" && it.label) parts.push(it.label); }
  for (const h of S.hw) parts.push(h.text, h.alt || "");
  for (const k in S.pdfText) parts.push(S.pdfText[k]);
  return parts.join(" • ").replace(/\s+/g, " ").slice(0, 40000);
}
const snippet = (t, q) => { const i = t.toLowerCase().indexOf(q); return i < 0 ? t.slice(0, 80) : (i > 30 ? "…" : "") + t.slice(Math.max(0, i - 30), i + q.length + 50).trim() + "…"; };
async function runSearch(q) {
  const out = [], ql = q.toLowerCase();
  if (!ql) return out;
  for (const it of S.list) {
    let text = null, label = "";
    if (it.t === "tx") { text = it.text; label = "Text"; } else if (it.t === "nt") { text = it.text; label = "Sticky note"; } else if (it.t === "mx") { text = it.lines.join("  "); label = "Math"; } else if (it.t === "cc") { text = it.label || ""; label = "Circuit"; }
    if (text && text.toLowerCase().includes(ql)) out.push({ label, snip: snippet(text, ql), box: wbox(it) });
  }
  for (const h of S.hw) if (hwMatch(h, ql)) {
    let box = h.box;
    if (h.pg) { const p = S.pageMap.get(h.pg); if (!p) continue; box = { x0: p._x + h.box.x0, y0: p._y + h.box.y0, x1: p._x + h.box.x1, y1: p._y + h.box.y1 }; }
    out.push({ label: "Handwriting", snip: snippet(h.text, ql), box });
  }
  if (S.mode === "doc") {
    for (let i = 0; i < S.pages.length; i++) { const p = S.pages[i]; if (p.kind !== "pdf") continue; const t = await pdfText(p.blob, p.index); if (t.toLowerCase().includes(ql)) out.push({ label: `PDF · page ${i + 1}`, snip: snippet(t, ql), box: { x0: p._x, y0: p._y, x1: p._x + p.w, y1: p._y + p.h } }); }
  } else {
    for (const it of S.list) if (it.t === "pdf") { const t = await pdfText(it.blob, it.page); if (t.toLowerCase().includes(ql)) out.push({ label: `PDF · page ${it.page + 1}`, snip: snippet(t, ql), box: wbox(it) }); }
  }
  return out;
}
let flash = null;
function focusResult(r) {
  flyTo(fitBox(r.box, 0.6));
  flash = { box: r.box, until: performance.now() + 1800 }; invalidateOverlay();
}
const hwMatch = (h, ql) => { const t = (h.text + " " + (h.alt || "")).toLowerCase(); return t.includes(ql) || t.replace(/\s+/g, "").includes(ql.replace(/\s+/g, "")); };
function openSearch(anchor) {
  togglePop("#eSearch", anchor, pop => {
    const inp = el("input", { class: "field", id: "esq", type: "search", placeholder: "Search this file", autocomplete: "off" });
    const list = el("div", { class: "sr-list" });
    const status = el("p", { class: "help" });
    let tmr = 0, seq = 0;
    const go = () => { clearTimeout(tmr); tmr = setTimeout(async () => {
      const my = ++seq, q = inp.value.trim(); list.innerHTML = "";
      if (!q) { status.textContent = searchHelp(); return; }
      status.textContent = "Searching…";
      const res = await runSearch(q); if (my !== seq) return;
      status.textContent = res.length ? `${res.length} result${res.length === 1 ? "" : "s"}` : (prefs.hw === "off" ? "No matches. Turn on handwriting reading below to search what you wrote with the pen." : "No matches.");
      for (const r of res.slice(0, 80)) list.append(el("button", { class: "sr-row", onclick: () => focusResult(r) }, el("small", { text: r.label }), el("span", { text: r.snip })));
    }, 200); };
    inp.addEventListener("input", go);
    inp.addEventListener("keydown", e => e.stopPropagation());
    const hwBox = el("div", { class: "sr-hw" });
    const drawHw = () => {
      hwBox.innerHTML = "";
      const mode = segmented("hwMode", [["google", "Free"], ["ai", "AI key"], ["off", "Off"]], prefs.hw, v => {
        prefs.hw = v; savePrefs(); drawHw(); status.textContent = searchHelp();
        if (v === "google") readHandwriting({ status }).then(go);
      });
      const lang = el("select", { class: "field sm", "aria-label": "Handwriting language", onchange: e => { prefs.hwLang = e.target.value; savePrefs(); S.hw = []; hwCache.clear(); markDirty(); readHandwriting({ status }).then(go); } },
        ...[["en", "English"], ["fr", "Français"], ["it", "Italiano"], ["es", "Español"], ["de", "Deutsch"]].map(([v, l]) => el("option", { value: v, text: l, selected: prefs.hwLang === v })));
      const now = el("button", { class: "btn small", disabled: prefs.hw === "off", onclick: () => readHandwriting({ status, force: true, btn: now }).then(go), html: icon("pen-ball") + "<span>Read now</span>" });
      hwBox.append(el("div", { class: "sr-hw-row" }, el("strong", { text: "Handwriting" }), mode.node), el("div", { class: "sr-hw-row" }, lang, now),
        el("p", { class: "help small", text: prefs.hw === "google" ? "Reads your pen writing automatically a few seconds after you stop writing. Uses Google's free handwriting recognition: only the pen strokes (not pictures of the page) are sent to Google, and it needs internet." : prefs.hw === "ai" ? "Uses your AI tutor key to read pictures of your handwriting. Tap Read now after writing." : "Handwriting isn't read, so only typed text, math, sticky notes and PDF text are searchable." }));
    };
    drawHw();
    pop.append(el("h3", { text: "Search" }), inp, status, list, hwBox);
    status.textContent = searchHelp();
    setTimeout(() => inp.focus(), 50);
  });
}
function searchHelp() {
  const n = S.hw.length;
  return `Finds typed text, sticky notes, math, PDF text${prefs.hw !== "off" ? " and handwriting" : ""}.` + (prefs.hw !== "off" ? ` ${n} handwriting area${n === 1 ? "" : "s"} read so far.` : "");
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
// groups strokes that touch (with a small gap) into areas --> sweep over boxes sorted by x so it stays fast on big canvases
function strokeClusters() {
  const strokes = S.list.filter(it => it.t === "s" && it.pen !== "hl" && !(layerOf(it) || {}).hidden);
  const boxes = strokes.map(it => { const b = wbox(it), g = 46 * it.u; return { x0: b.x0 - g, y0: b.y0 - g, x1: b.x1 + g, y1: b.y1 + g }; });
  const parent = strokes.map((_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const order = strokes.map((_, i) => i).sort((a, b) => boxes[a].x0 - boxes[b].x0);
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi], a = boxes[i];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj], b = boxes[j];
      if (b.x0 > a.x1) break;
      if (S.mode === "doc" && strokes[i].pg !== strokes[j].pg) continue;
      if (a.y0 <= b.y1 && b.y0 <= a.y1) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  strokes.forEach((it, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(it); });
  return [...groups.values()].filter(g => g.length >= 2 || (g[0] && g[0].pts.length > 30)).map(g => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of g) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
    return { items: g, box: { x0, y0, x1, y1 }, sig: hashStr(g.map(i => i.id).sort().join(",")), pg: S.mode === "doc" ? g[0].pg : null };
  });
}
// splits an area into lines of writing --> tall strokes set the lines, then small ones (dots, dashes, accents) join the closest line
function hwLines(items) {
  const st = items.map(it => { const b = wbox(it); return { it, b, cy: (b.y0 + b.y1) / 2, h: b.y1 - b.y0 }; });
  const hs = st.map(s => s.h).sort((a, b) => a - b), med = Math.max(hs[Math.floor(hs.length / 2)] || 1, 1e-9);
  const big = st.filter(s => s.h >= med * 0.35).sort((a, b) => b.h - a.h), small = st.filter(s => s.h < med * 0.35);
  const lines = [];
  for (const s of big) {
    let best = null, bd = Infinity;
    for (const L of lines) { const d = Math.abs(s.cy - L.cy); if (d < Math.max(L.h, s.h) * 0.6 && d < bd) { best = L; bd = d; } }
    if (best) { best.items.push(s); best.y0 = Math.min(best.y0, s.b.y0); best.y1 = Math.max(best.y1, s.b.y1); }
    else lines.push(best = { items: [s], y0: s.b.y0, y1: s.b.y1 });
    best.cy = (best.y0 + best.y1) / 2; best.h = best.y1 - best.y0;
  }
  for (const s of small) {
    let best = null, bd = Infinity;
    for (const L of lines) { const d = s.cy < L.y0 ? L.y0 - s.cy : s.cy > L.y1 ? s.cy - L.y1 : 0; if (d < L.h * 1.1 && d < bd) { best = L; bd = d; } }
    if (best) best.items.push(s); else lines.push({ items: [s], y0: s.b.y0, y1: s.b.y1, cy: s.cy, h: s.h });
  }
  return lines.sort((a, b) => a.cy - b.cy).map(L => L.items.map(s => s.it).sort((a, b) => S.list.indexOf(a) - S.list.indexOf(b)));
}
// one line of strokes --> the ink format Google's recognizer wants: [[xs], [ys], [times]] per stroke
function hwInk(items) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) { const b = wbox(it); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
  const k = 120 / Math.max(y1 - y0, 1e-12); let t = 0;
  const ink = items.map(it => {
    const P = it.pts, n = P.length / 3, step = Math.max(1, Math.floor(n / 80)), xs = [], ys = [], ts = [];
    for (let i = 0; i < n; i += step) { const w = G.toWorldPt(it, P[i * 3], P[i * 3 + 1]); xs.push(Math.round((w.x - x0) * k)); ys.push(Math.round((w.y - y0) * k)); ts.push(t += 8); }
    t += 120; return [xs, ys, ts];
  });
  return { ink, w: Math.max(1, Math.round((x1 - x0) * k)), h: 120 };
}
const hwCache = new Map();
async function googleRead(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i += 8) {
    const batch = lines.slice(i, i + 8).map(hwInk);
    const body = { options: "enable_pre_space", requests: batch.map(b => ({ writing_guide: { writing_area_width: b.w, writing_area_height: b.h }, ink: b.ink, language: prefs.hwLang || "en" })) };
    const r = await fetch("https://inputtools.google.com/request?ime=handwriting&app=autodraw&dbg=1&cs=1&oe=UTF-8", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j[0] !== "SUCCESS") throw new Error("The handwriting reader didn't answer. Check your internet.");
    for (const res of j[1] || []) out.push((res && res[1]) || []);
  }
  return out;
}
async function readArea(c) {
  if (prefs.hw === "ai") {
    const b = c.box, bw = b.x1 - b.x0, bh = b.y1 - b.y0, k = Math.min(1200 / Math.max(bw, bh), 3 / Math.min(...c.items.map(i => i.u)));
    const v = { cam: { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, z: k, r: 0 }, W: Math.max(32, Math.round(bw * k)), H: Math.max(32, Math.round(bh * k)), dpr: 1 };
    const ids = new Set(c.items.map(i => i.id)), cv2 = document.createElement("canvas"); cv2.width = v.W; cv2.height = v.H;
    const x = cv2.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, v.W, v.H);
    const savedTone = S.bg.tone; S.bg.tone = "white";
    renderScene(x, v, { transparent: true, pages: false, filter: it => ids.has(it.id) });
    S.bg.tone = savedTone;
    const bg = document.createElement("canvas"); bg.width = v.W; bg.height = v.H; const bx = bg.getContext("2d"); bx.fillStyle = "#fff"; bx.fillRect(0, 0, v.W, v.H); bx.drawImage(cv2, 0, 0);
    return { text: (await callVision("Transcribe the handwriting in this image exactly. Write math in plain text (x^2, sqrt(x)). Reply with only the transcription, nothing else. If it's a drawing with no words, reply with a few words describing it.", bg.toDataURL("image/png"))).trim(), alt: "" };
  }
  const lines = hwLines(c.items), keys = lines.map(L => hashStr(L.map(i => i.id).join(",") + (prefs.hwLang || "en")));
  const need = lines.filter((_, i) => !hwCache.has(keys[i]));
  if (need.length) { const got = await googleRead(need); let gi = 0; lines.forEach((_, i) => { if (!hwCache.has(keys[i])) hwCache.set(keys[i], got[gi++] || []); }); }
  const cands = keys.map(k => hwCache.get(k) || []);
  return { text: cands.map(c => c[0] || "").filter(Boolean).join("\n"), alt: cands.map(c => c.slice(1, 4).join(" ")).join(" ") };
}
let hwBusy = false, hwTimer = 0;
// called on every edit --> waits until you stop writing for a bit, then reads the new areas quietly
function scheduleHw() {
  if (prefs.hw !== "google") return;
  clearTimeout(hwTimer); hwTimer = setTimeout(() => { if (isOpen && !action && !gesture) readHandwriting({ quiet: true }); }, 2500);
}
async function readHandwriting({ status, btn, force = false, quiet = false } = {}) {
  if (hwBusy || prefs.hw === "off") return;
  if (prefs.hw === "ai" && !aiReady()) { if (quiet || !(await openAiSetup())) return; }
  if (prefs.hw === "google" && !navigator.onLine) { if (status) status.textContent = "You're offline. Handwriting will be read when you're back online."; return; }
  const say = t => { if (status) status.textContent = t; };
  const clusters = strokeClusters(), known = new Set(S.hw.map(h => h.sig)), live = new Set(clusters.map(c => c.sig));
  const before = S.hw.length; S.hw = S.hw.filter(h => live.has(h.sig)); // forget the areas that don't exist anymore
  let changed = S.hw.length !== before;
  const todo = force && prefs.hw === "google" ? clusters : clusters.filter(c => !known.has(c.sig)); // forcing is cheap here, lines already read come from the cache
  if (!todo.length) { say(searchHelp()); if (changed) markDirty(); return; }
  hwBusy = true; if (btn) btn.disabled = true;
  let done = 0;
  try {
    for (const c of todo) {
      say(`Reading handwriting ${done + 1} of ${todo.length}…`);
      const { text, alt } = await readArea(c);
      const box = c.pg ? (() => { const p = S.pageMap.get(c.pg); return { x0: c.box.x0 - p._x, y0: c.box.y0 - p._y, x1: c.box.x1 - p._x, y1: c.box.y1 - p._y }; })() : c.box;
      S.hw = S.hw.filter(h => h.sig !== c.sig);
      if (text) S.hw.push({ sig: c.sig, text, alt, box, pg: c.pg });
      done++; changed = true;
      if (prefs.hw === "ai" && done < todo.length && aiConf().provider === "gemini") await new Promise(r => setTimeout(r, 4200)); // wait between calls --> stays under the free per minute limits
    }
    say(`Read ${done} handwriting area${done === 1 ? "" : "s"}. They're searchable now, here and from the library.`);
  } catch (e) {
    say(`Stopped after ${done}: ${e.message || e}`);
  } finally { hwBusy = false; if (btn) btn.disabled = false; if (changed) markDirty(); }
}

// ---------- public API ----------
let bound = false;
function bindOnce() {
  if (bound) return; bound = true;
  cv = $("#cv"); ov = $("#ov"); ctx = cv.getContext("2d"); octx = ov.getContext("2d");
  cv.addEventListener("pointerdown", onDown);
  cv.addEventListener("pointermove", onMove);
  cv.addEventListener("pointerup", e => onUp(e, false));
  cv.addEventListener("pointercancel", e => onUp(e, true));
  cv.addEventListener("lostpointercapture", e => { if (touches.has(e.pointerId) || (action && action.pointerId === e.pointerId)) onUp(e, true); });
  cv.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") { cursor = null; invalidateOverlay(); } });
  for (const ev of ["touchstart", "touchmove"]) cv.addEventListener(ev, e => e.preventDefault(), { passive: false });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  cv.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", e => { if (e.key === " ") spaceDown = false; });
  window.addEventListener("resize", () => { if (isOpen) { resize(); positionText(); placeHud(); } });
  darkScheme.addEventListener && darkScheme.addEventListener("change", () => { inkCache.clear(); invalidate(); });
  $("#eBack").addEventListener("click", () => close());
  $("#eUndo").addEventListener("click", undo);
  $("#eRedo").addEventListener("click", redo);
  $("#eTitle").addEventListener("click", async () => { const v = await promptDialog({ title: "Rename", value: node.name }); if (v) { node.name = v; updateTitle(); await db.put("nodes", node); } });
  $("#eInsert").addEventListener("click", e => openInsertMenu(e.currentTarget));
  $("#eMore").addEventListener("click", e => { e.stopPropagation(); openSettings(e.currentTarget); });
  $("#ePagesBtn").addEventListener("click", openPagesPanel);
  $("#ePagesClose").addEventListener("click", closePagesPanel);
  $("#ePageInd").addEventListener("click", openPagesPanel);
  $("#eZoomIn").addEventListener("click", () => zoomAt(W / 2, H / 2, 1.25));
  $("#eZoomOut").addEventListener("click", () => zoomAt(W / 2, H / 2, 0.8));
  $("#eZoom").addEventListener("click", () => animateCam(Object.assign({}, S.cam, { z: 1 })));
  $("#eFit").addEventListener("click", fitView);
  $("#eRot").addEventListener("click", () => animateCam(Object.assign({}, S.cam, { r: 0 })));
  $("#eSettings").addEventListener("pointerdown", e => e.stopPropagation());
  $("#eLayers").addEventListener("pointerdown", e => e.stopPropagation());
  $("#eLayersBtn").addEventListener("click", e => { e.stopPropagation(); toggleLayersPanel(e.currentTarget); });
  $("#eShare").addEventListener("click", () => openExport());
  $("#eSearchBtn").addEventListener("click", e => { e.stopPropagation(); openSearch(e.currentTarget); });
  $("#eMarksBtn").addEventListener("click", e => { e.stopPropagation(); openMarks(e.currentTarget); });
  $("#eBackView").addEventListener("click", goBack);
  $("#eTimerChip").addEventListener("click", e => { e.stopPropagation(); openTimer(e.currentTarget); });
  $("#eRec").addEventListener("click", e => { e.stopPropagation(); toggleRecord(); });
  $("#eRecList").addEventListener("click", e => { e.stopPropagation(); openRecList(e.currentTarget); });
  $("#eRecs").addEventListener("pointerdown", e => e.stopPropagation());
  $("#ePlayer").addEventListener("pointerdown", e => e.stopPropagation());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && rec) stopRecord(true); });
  for (const id of ["#eMarks", "#eHist", "#eTimer", "#eSearch", "#cardBar"]) $(id).addEventListener("pointerdown", e => e.stopPropagation());
  $("#cbUse").addEventListener("click", () => finishCard(true));
  $("#cbSkip").addEventListener("click", () => finishCard(false));
  $("#cbCancel").addEventListener("click", cancelCard);
  if (timer.running) timerStart(); else timerTick();
  { const q = $("#eQuick"); let lp = 0;
    q.addEventListener("pointerdown", e => { e.stopPropagation(); lp = setTimeout(() => { lp = -1; quickMenu(); }, 480); });
    q.addEventListener("pointerup", () => { if (lp > 0) { clearTimeout(lp); lp = 0; setTool(quickNext()); } else lp = 0; });
    q.addEventListener("pointercancel", () => { clearTimeout(lp); lp = 0; });
    q.addEventListener("contextmenu", e => { e.preventDefault(); clearTimeout(lp); lp = -1; quickMenu(); }); }
  $("#eMoreTools").addEventListener("pointerdown", e => e.stopPropagation());
  $("#graphPanel").addEventListener("pointerdown", e => e.stopPropagation());
  $("#mathPanel").addEventListener("pointerdown", e => e.stopPropagation());
  $("#mathPanel").addEventListener("wheel", e => e.stopPropagation(), { passive: true });
  $("#mathKb").addEventListener("pointerdown", e => e.stopPropagation());
  $("#mpDone").addEventListener("click", () => closeMath());
  $("#mpFmt").addEventListener("click", e => { e.stopPropagation(); if (mathEd) blockFormatMenu(e.currentTarget); });
  $("#mpCheck").addEventListener("click", e => { if (!mathEd) return; const it = mathEd.it; it.check = it.check === false; e.currentTarget.setAttribute("aria-pressed", String(it.check !== false)); mathChanged(true); });
  $("#mpMore").addEventListener("click", e => { e.stopPropagation(); if (mathEd) mathMoreMenu(e.currentTarget); });
  $("#mpCam").addEventListener("click", e => { e.stopPropagation(); if (mathEd) photoMenu(e.currentTarget); });
  $("#mpKb").addEventListener("click", () => { showKb($("#mathKb").hidden); layoutMathPanel(); if (mathEd) focusRow(mathEd.focus); });
  $("#mtSend").addEventListener("click", askTutor);
  $("#mtQ").addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); askTutor(); } });
  $("#mtQ").addEventListener("focus", () => { kbTarget = $("#mtQ"); });
  $("#mtClose").addEventListener("click", () => { $("#mcTutor").hidden = true; if (mathEd) focusRow(mathEd.focus); });
  bindMathGraph();
  const ted = $("#ted");
  ted.addEventListener("input", positionText);
  ted.addEventListener("blur", () => setTimeout(() => { if (editing && document.activeElement !== ted) commitText(); }, 0));
  buildSelbar();
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  const oldW = W;
  W = window.innerWidth; H = window.innerHeight;
  // documents keep the same page to screen width when the iPad rotates
  if (S.mode === "doc" && oldW && oldW !== W) S.cam.z *= W / oldW;
  for (const c of [cv, ov]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
  camUpdated();
}

export async function openFile(n, onClose) {
  bindOnce();
  node = n; onCloseCb = onClose;
  const content = (await db.get("content", n.id)) || { id: n.id, items: [], pages: [] };
  S.mode = n.type === "doc" ? "doc" : "canvas";
  S.list = []; S.map = new Map(); S.maxZ = 0; S.sel = new Set(); S.undo = []; S.redo = []; S.dirty = false;
  S.pages = (content.pages || []).map(p => Object.assign({}, p));
  S.layers = (content.layers && content.layers.length ? content.layers : [{ id: "L1", name: "Layer 1", opacity: 1 }]).map(l => Object.assign({}, l));
  S.activeLayer = S.layers[S.layers.length - 1].id;
  S.bg = Object.assign({ paper: prefs.paper, tone: prefs.tone === "light" ? "mist" : prefs.tone === "dark" ? "night" : prefs.tone }, content.bg || {});
  S.mathRes = new Map(); S.mathScope = new Map(); S.mathSig = "";
  S.marks = Array.isArray(content.marks) ? content.marks : []; S.hw = Array.isArray(content.hw) ? content.hw : []; S.recs = Array.isArray(content.recs) ? content.recs : []; S.pdfText = content.pdfText || {};
  viewHist.length = 0; lastSettled = null; cardDraft = null; updateBackBtn();
  layoutPages(true);
  for (const o of content.items || []) {
    const it = Object.assign({}, o);
    if (it.t === "s" && !(it.pts instanceof Float32Array)) it.pts = Float32Array.from(it.pts || []);
    if (!S.layers.some(l => l.id === it.ly)) it.ly = S.layers[0].id;
    if (S.mode === "doc" && it.pg) {
      const p = S.pageMap.get(it.pg);
      if (p) { it.ox += p._x; it.oy += p._y; it._pgx = p._x; it._pgy = p._y; } else it.pg = null;
    }
    insertItem(it);
  }
  recomputeMath(true);
  action = null; gesture = null; tap = null; inertia = null; touches.clear(); rulerG = null; // nothing left over from the last file
  setTimeout(updateRecList, 0);
  $("#home").hidden = true; $("#editor").hidden = false; isOpen = true;
  document.body.classList.add("editing");
  buildBar(); renderOptions(); updateTitle(); updateUndo(); setSaveStatus("Saved");
  W = window.innerWidth; H = window.innerHeight;
  const cam = lsGet("dp2:cam:" + n.id, null);
  if (cam && isFinite(cam.cx) && isFinite(cam.cy) && cam.z > 0) S.cam = { cx: cam.cx, cy: cam.cy, z: cam.z * (S.mode === "doc" && cam.W ? W / cam.W : 1), r: cam.r || 0 };
  else if (S.mode === "doc" && S.pages.length) { const z = Math.min((W - 48) / Math.max(...S.pages.map(p => p.w)), 3); S.cam = { cx: 0, cy: (H / 2 - 92) / z, z, r: 0 }; }
  else S.cam = { cx: 0, cy: 0, z: 1, r: 0 };
  if (!prefs.rotate[S.mode === "doc" ? "doc" : "canvas"]) S.cam.r = 0;
  resize();
  closePagesPanel(); closePopovers(); placeHud();
  if (!lsGet("dp2:coach", false)) { lsSet("dp2:coach", true); toast("Pencil writes · one finger scrolls · pinch to zoom · two-finger tap undoes", 6000); }
}
export async function close() {
  if (!isOpen) return;
  commitText(); cancelAction(); closeMath(); closeGraphPanel(); closeMoreTools();
  if (rec) await stopRecord(true);
  closeReplay();
  clearTimeout(saveTimer); await saveNow(true);
  isOpen = false;
  await makeThumb();
  pdfm.dropDetails();
  $("#editor").hidden = true; $("#home").hidden = false; document.body.classList.remove("editing");
  closePagesPanel(); closePopovers(); closeMenu();
  const cb = onCloseCb; node = null; if (cb) cb();
}
export const isEditing = () => isOpen;
// for testing in a desktop browser
export const _debug = { S, prefs, w2s, s2w, get W() { return W; }, get H() { return H; } };
