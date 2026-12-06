// PDF loading and page rendering --> resolution ladder plus a sharp "detail" pass,
// so the slides stay crisp at any zoom level
import * as db from "./db.js";

const lib = () => window.pdfjsLib;
let ready = false;
function init() {
  if (ready) return;
  if (!lib()) throw new Error("PDF engine failed to load");
  lib().GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
  ready = true;
}

const docs = new Map();
export function loadDoc(blobId) {
  if (!docs.has(blobId)) {
    const p = (async () => {
      init();
      const rec = await db.get("blobs", blobId);
      if (!rec) throw new Error("PDF file is missing");
      return lib().getDocument({ data: new Uint8Array(rec.data.slice(0)), isEvalSupported: false }).promise;
    })();
    p.catch(() => docs.delete(blobId));
    docs.set(blobId, p);
  }
  return docs.get(blobId);
}

// Read a PDF the user picked --> returns the page sizes (in PDF points, rotation applied)
export async function inspect(buffer) {
  init();
  const pdf = await lib().getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false }).promise;
  const sizes = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pg = await pdf.getPage(i); const vp = pg.getViewport({ scale: 1 });
    sizes.push([vp.width, vp.height]);
  }
  pdf.destroy();
  return sizes;
}

let onUpdate = () => {};
export function setUpdateHandler(fn) { onUpdate = fn; }

const MAX_DIM = 4096, MAX_PIXELS = 36e6;
const cache = new Map(); // key --> {canvas, level, used}
let pixels = 0;
const queue = []; let active = 0;
const pending = new Set();

function baseKey(blob, page, rot) { return blob + ":" + page + ":" + (rot || 0); }

async function renderJob(blob, page, rot, scale, region) {
  const pdf = await loadDoc(blob);
  const pg = await pdf.getPage(page + 1);
  const opts = { scale, rotation: (pg.rotate + (rot || 0)) % 360 };
  if (region) { opts.offsetX = -region.x0 * scale; opts.offsetY = -region.y0 * scale; }
  const vp = pg.getViewport(opts);
  const w = Math.max(1, Math.ceil(region ? (region.x1 - region.x0) * scale : vp.width));
  const h = Math.max(1, Math.ceil(region ? (region.y1 - region.y0) * scale : vp.height));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d", { alpha: false });
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  await pg.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}

function pump() {
  while (active < 2 && queue.length) {
    // most recently requested first, because that's what's on screen now
    const job = queue.pop();
    active++;
    job.run().catch(() => {}).finally(() => { active--; pump(); });
  }
}
function enqueue(id, run) {
  if (pending.has(id)) return;
  pending.add(id);
  queue.push({ id, run: () => run().finally(() => pending.delete(id)) });
  // drop the oldest requests when scrolling fast, they'll get asked for again if they're still visible
  while (queue.length > 24) { const old = queue.shift(); pending.delete(old.id); }
  pump();
}

function evict() {
  if (pixels <= MAX_PIXELS) return;
  const now = performance.now();
  const entries = [...cache.entries()].sort((a, b) => a[1].used - b[1].used);
  for (const [k, e] of entries) {
    if (pixels <= MAX_PIXELS * 0.8) break;
    if (now - e.used < 500) continue;
    pixels -= e.canvas.width * e.canvas.height; e.canvas.width = e.canvas.height = 0; cache.delete(k);
  }
}

export function levelFor(w, h, scale) {
  const maxL = MAX_DIM / Math.max(w, h);
  let L = Math.pow(2, Math.ceil(Math.log2(Math.max(scale, 1e-6))));
  return Math.min(Math.max(L, 1 / 16), maxL);
}

// Best bitmap available right now for this page, and schedules a better one if needed
// w,h = page size in points (rotation applied), scale = device pixels per point
export function bitmap(blob, page, rot, w, h, scale) {
  const bk = baseKey(blob, page, rot), L = levelFor(w, h, scale), key = bk + "@" + L;
  const now = performance.now();
  let hit = cache.get(key);
  if (hit) { hit.used = now; return hit; }
  enqueue(key, async () => {
    const c = await renderJob(blob, page, rot, L);
    cache.set(key, { canvas: c, level: L, used: performance.now() }); pixels += c.width * c.height; evict(); onUpdate();
  });
  // fall back to the closest level we have
  let best = null;
  for (const [k, e] of cache) if (k.startsWith(bk + "@") && (!best || Math.abs(Math.log2(e.level / L)) < Math.abs(Math.log2(best.level / L)))) best = e;
  if (best) best.used = now;
  return best;
}
export function maxLevel(w, h) { return MAX_DIM / Math.max(w, h); }

// Sharp render of only the visible part of a page --> for zoom levels past the ladder
const details = new Map();
export function detail(blob, page, rot) { const d = details.get(baseKey(blob, page, rot)); if (d) d.used = performance.now(); return d && d.canvas ? d : null; }
export function requestDetail(blob, page, rot, region, scale) {
  const bk = baseKey(blob, page, rot), cur = details.get(bk);
  if (cur && cur.scale === scale && cur.region.x0 === region.x0 && cur.region.y0 === region.y0 && cur.region.x1 === region.x1) return;
  const token = {};
  details.set(bk, Object.assign(cur || {}, { token, want: { region, scale } }));
  enqueue("detail:" + bk + ":" + scale + ":" + region.x0.toFixed(1) + region.y0.toFixed(1), async () => {
    const c = await renderJob(blob, page, rot, scale, region);
    const d = details.get(bk); if (!d || d.token !== token) return;
    if (d.canvas) d.canvas.width = d.canvas.height = 0;
    d.canvas = c; d.region = region; d.scale = scale; d.used = performance.now(); onUpdate();
  });
}
export function dropDetails() { for (const d of details.values()) { if (d.canvas) d.canvas.width = d.canvas.height = 0; } details.clear(); }

// One off render (thumbnails, export)
export function renderPage(blob, page, rot, scale) { return renderJob(blob, page, rot, scale); }
export function renderRegion(blob, page, rot, scale, region) { return renderJob(blob, page, rot, scale, region); }
export async function pageCount(blob) { return (await loadDoc(blob)).numPages; }
