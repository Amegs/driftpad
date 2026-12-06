// One file library backups, plus optional sync through the user's own Dropbox (app folder)
import * as db from "./db.js";

const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
function toB64(buf) { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function fromB64(str) { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
const plainContent = c => Object.assign({}, c, { items: (c.items || []).map(it => it.pts ? Object.assign({}, it, { pts: Array.from(it.pts, v => Math.round(v * 100) / 100) }) : it) });
export const stamp = n => Math.max(n.updated || 0, n.meta || 0);
export function noteDeleted(ids) { const d = lsGet("dp2:deleted", {}); for (const id of ids) d[id] = Date.now(); lsSet("dp2:deleted", d); }

// ---------- backup file ----------
export async function exportLibrary(onProgress) {
  const [nodes, contents, cards, blobKeys] = await Promise.all([db.all("nodes"), db.all("content"), db.all("cards"), db.keys("blobs")]);
  const blobs = {};
  let i = 0;
  for (const k of blobKeys) { const rec = await db.get("blobs", k); if (rec) blobs[k] = { type: rec.type, name: rec.name, data: toB64(rec.data) }; onProgress && onProgress(++i, blobKeys.length); }
  const out = { format: "driftpad-library", version: 1, created: Date.now(), nodes, contents: contents.map(plainContent), cards, blobs };
  lsSet("dp2:lastBackup", Date.now());
  return new Blob([JSON.stringify(out)], { type: "application/json" });
}
export async function importLibrary(file) {
  let d;
  try { d = JSON.parse(await file.text()); } catch (_) { throw new Error("That isn't a Driftpad backup."); }
  if (!d || d.format !== "driftpad-library") throw new Error("That isn't a Driftpad backup. (Single notebooks use Import Driftpad file.)");
  const local = new Map((await db.all("nodes")).map(n => [n.id, n]));
  let added = 0, updated = 0, kept = 0;
  for (const [id, rec] of Object.entries(d.blobs || {})) if (!(await db.get("blobs", id))) await db.put("blobs", { id, type: rec.type, name: rec.name, data: fromB64(rec.data) });
  const contents = new Map((d.contents || []).map(c => [c.id, c]));
  for (const n of d.nodes || []) {
    const mine = local.get(n.id);
    if (mine && stamp(mine) >= stamp(n)) { kept++; continue; }
    if (contents.has(n.id)) await db.put("content", contents.get(n.id));
    await db.put("nodes", n); mine ? updated++ : added++;
  }
  for (const c of d.cards || []) { const mine = await db.get("cards", c.id); if (!mine || (c.updated || 0) > (mine.updated || 0)) await db.put("cards", c); }
  return { added, updated, kept };
}

// ---------- Dropbox (PKCE, no redirect --> the user pastes the code Dropbox shows) ----------
const API = "https://api.dropboxapi.com", CONTENT = "https://content.dropboxapi.com";
export const dbx = {
  key: () => lsGet("dp2:dbxKey", ""),
  connected: () => !!lsGet("dp2:dbxTok", null),
  last: () => lsGet("dp2:dbxLast", 0),
  disconnect() { localStorage.removeItem("dp2:dbxTok"); },
};
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function authURL(appKey) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  lsSet("dp2:dbxKey", appKey.trim()); lsSet("dp2:dbxVerifier", verifier);
  return `https://www.dropbox.com/oauth2/authorize?client_id=${encodeURIComponent(appKey.trim())}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256&token_access_type=offline`;
}
async function tokenRequest(params) {
  const r = await fetch(API + "/oauth2/token", { method: "POST", body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || `Dropbox answered ${r.status}`);
  return j;
}
export async function finishAuth(code) {
  const j = await tokenRequest({ code: code.trim(), grant_type: "authorization_code", code_verifier: lsGet("dp2:dbxVerifier", ""), client_id: dbx.key() });
  lsSet("dp2:dbxTok", { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 14000) * 1000 });
}
async function token() {
  const t = lsGet("dp2:dbxTok", null); if (!t) throw new Error("Dropbox isn't connected.");
  if (Date.now() < t.exp - 60000) return t.access;
  const j = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh, client_id: dbx.key() });
  t.access = j.access_token; t.exp = Date.now() + (j.expires_in || 14000) * 1000; lsSet("dp2:dbxTok", t);
  return t.access;
}
async function dl(path) {
  const r = await fetch(CONTENT + "/2/files/download", { method: "POST", headers: { Authorization: "Bearer " + await token(), "Dropbox-API-Arg": JSON.stringify({ path }) } });
  if (r.status === 409) return null;
  if (!r.ok) throw new Error(`Dropbox download failed (${r.status})`);
  return r.arrayBuffer();
}
async function ul(path, data) {
  const r = await fetch(CONTENT + "/2/files/upload", { method: "POST", headers: { Authorization: "Bearer " + await token(), "Dropbox-API-Arg": JSON.stringify({ path, mode: "overwrite", mute: true }), "Content-Type": "application/octet-stream" }, body: data });
  if (!r.ok) throw new Error(`Dropbox upload failed (${r.status})`);
}
const dlJSON = async p => { const b = await dl(p); return b ? JSON.parse(new TextDecoder().decode(b)) : null; };
const ulJSON = (p, v) => ul(p, new TextEncoder().encode(JSON.stringify(v)));

let syncing = null;
export function sync(onProgress) { if (!syncing) syncing = runSync(onProgress).finally(() => { syncing = null; }); return syncing; }
async function runSync(onProgress) {
  if (!navigator.onLine) throw new Error("You're offline. Sync will run when you're back online.");
  const say = t => onProgress && onProgress(t);
  say("Checking Dropbox…");
  const man = (await dlJSON("/manifest.json")) || { nodes: {}, deleted: {}, blobs: {} };
  man.nodes = man.nodes || {}; man.deleted = man.deleted || {}; man.blobs = man.blobs || {};
  const localNodes = new Map((await db.all("nodes")).map(n => [n.id, n]));
  const localDeleted = lsGet("dp2:deleted", {});
  let pushed = 0, pulled = 0, removed = 0;
  // deletions made on other devices
  for (const [id, t] of Object.entries(man.deleted)) {
    const n = localNodes.get(id);
    if (n && stamp(n) <= t) { await db.del("nodes", id); await db.del("content", id); for (const c of (await db.all("cards")).filter(c => c.node === id)) await db.del("cards", c.id); localNodes.delete(id); removed++; }
  }
  // deletions made here
  for (const [id, t] of Object.entries(localDeleted)) { man.deleted[id] = Math.max(man.deleted[id] || 0, t); delete man.nodes[id]; }
  const pushBlobs = async ids => { for (const b of ids || []) if (!man.blobs[b]) { const rec = await db.get("blobs", b); if (rec) { await ul("/blobs/" + b, rec.data); man.blobs[b] = { type: rec.type, name: rec.name || "" }; } } };
  const pullBlobs = async ids => { for (const b of ids || []) if (!(await db.get("blobs", b)) && man.blobs[b]) { const data = await dl("/blobs/" + b); if (data) await db.put("blobs", { id: b, data, type: man.blobs[b].type, name: man.blobs[b].name }); } };
  const ids = new Set([...localNodes.keys(), ...Object.keys(man.nodes)]);
  let i = 0;
  for (const id of ids) {
    i++; if (localDeleted[id] || (man.deleted[id] && !localNodes.has(id))) continue;
    const mine = localNodes.get(id), theirs = man.nodes[id];
    if (mine && (!theirs || stamp(mine) > stamp(theirs))) {
      say(`Uploading ${i} of ${ids.size}: ${mine.name}`);
      if (mine.type !== "folder") { const c = await db.get("content", id); if (c) { await pushBlobs(c.blobs); await ulJSON(`/content/${id}.json`, plainContent(c)); } }
      man.nodes[id] = mine; delete man.deleted[id]; pushed++;
    } else if (theirs && (!mine || stamp(theirs) > stamp(mine))) {
      say(`Downloading ${i} of ${ids.size}: ${theirs.name}`);
      if (theirs.type !== "folder") { const c = await dlJSON(`/content/${id}.json`); if (c) { await pullBlobs(c.blobs); await db.put("content", c); } }
      await db.put("nodes", theirs); pulled++;
    }
  }
  // flashcards --> keep the most recently reviewed copy of each one
  say("Syncing flashcards…");
  const remoteCards = (await dlJSON("/cards.json")) || [], localCards = await db.all("cards");
  const merged = new Map(remoteCards.filter(c => !man.deleted[c.node]).map(c => [c.id, c]));
  for (const c of localCards) { const r = merged.get(c.id); if (!r || (c.updated || c.created || 0) >= (r.updated || r.created || 0)) merged.set(c.id, c); }
  for (const c of merged.values()) {
    const l = localCards.find(x => x.id === c.id);
    if (!l || (c.updated || 0) > (l.updated || 0)) { await pullBlobs([c.front, c.back].filter(Boolean)); await db.put("cards", c); }
    await pushBlobs([c.front, c.back].filter(Boolean));
  }
  await ulJSON("/cards.json", [...merged.values()]);
  await ulJSON("/manifest.json", man);
  lsSet("dp2:deleted", {}); lsSet("dp2:dbxLast", Date.now());
  return { pushed, pulled, removed };
}
