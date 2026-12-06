// .driftpad files --> a whole canvas or notebook (with its PDFs and pictures) in one file
// that another Driftpad user can open and keep editing
import * as db from "./db.js";

function toB64(buf) {
  const u = new Uint8Array(buf); let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(str) {
  const s = atob(str), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}

export async function exportBundle(id) {
  const node = await db.get("nodes", id);
  const content = (await db.get("content", id)) || {};
  const items = (content.items || []).map(it => it.pts ? Object.assign({}, it, { pts: Array.from(it.pts, v => Math.round(v * 100) / 100) }) : it);
  const blobs = {};
  for (const b of content.blobs || []) {
    const rec = await db.get("blobs", b);
    if (rec) blobs[b] = { type: rec.type, name: rec.name, data: toB64(rec.data) };
  }
  const c = Object.assign({}, content, { items }); delete c.id;
  const out = { format: "driftpad", version: 1, exported: Date.now(), node: { name: node.name, type: node.type, source: node.source || null, thumb: node.thumb || null }, content: c, blobs };
  return new Blob([JSON.stringify(out)], { type: "application/json" });
}

export async function importBundle(file, parent) {
  let d;
  try { d = JSON.parse(await file.text()); } catch (_) { throw new Error("That isn't a Driftpad file."); }
  if (!d || d.format !== "driftpad" || !d.node || !d.content) throw new Error("That isn't a Driftpad file.");
  const map = {};
  for (const [old, rec] of Object.entries(d.blobs || {})) {
    if (!rec || typeof rec.data !== "string") continue;
    const nid = db.uid("b"); map[old] = nid;
    await db.put("blobs", { id: nid, type: String(rec.type || "application/octet-stream"), name: String(rec.name || ""), data: fromB64(rec.data) });
  }
  const remap = o => { const x = Object.assign({}, o); if (x.blob) x.blob = map[x.blob] || x.blob; return x; };
  const c = d.content, id = db.uid("n");
  await db.put("content", Object.assign({}, c, {
    id,
    items: Array.isArray(c.items) ? c.items.map(remap) : [],
    pages: Array.isArray(c.pages) ? c.pages.map(remap) : [],
    layers: Array.isArray(c.layers) ? c.layers : undefined,
    blobs: (c.blobs || []).map(b => map[b] || b)
  }));
  const thumb = typeof d.node.thumb === "string" && /^data:image\/(png|jpeg|webp);/.test(d.node.thumb) ? d.node.thumb : null;
  const node = { id, type: d.node.type === "doc" ? "doc" : "canvas", name: String(d.node.name || "Imported").slice(0, 120), source: d.node.source === "pdf" ? "pdf" : d.node.source === "blank" ? "blank" : undefined, parent: parent || null, created: Date.now(), updated: Date.now(), thumb };
  await db.put("nodes", node);
  return node;
}
