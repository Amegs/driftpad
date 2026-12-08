// Library = folders, canvases, notebooks and imported PDFs
import * as db from "./db.js";
import { $, el, icon, iconBtn, toast, confirmDialog, promptDialog, choiceDialog, modal, menu, pickFile, segmented, shareFiles, safeName, isNative } from "./ui.js";
import { themeControls } from "./theme.js";
import * as editor from "./editor.js";
import * as STUDY from "./study.js";
import * as SYNC from "./sync.js";

let nodes = [], folder = null, query = "", filter = "all";
const FILTERS = [["all", "All"], ["fav", "★ Favourites"], ["canvas", "Canvases"], ["notebook", "Notebooks"], ["pdf", "PDFs"]];
const matches = n => {
  if (filter === "all") return true;
  if (n.type === "folder") return false;
  if (filter === "fav") return !!n.fav;
  if (filter.startsWith("tag:")) return (n.tags || []).includes(filter.slice(4));
  return filter === "canvas" ? n.type === "canvas" && n.source !== "pdf" : filter === "pdf" ? n.source === "pdf" : n.type === "doc" && n.source !== "pdf";
};
const allTags = () => [...new Set(nodes.flatMap(n => n.tags || []))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
let sort = (() => { try { return localStorage.getItem("dp2:sort") || "recent"; } catch (_) { return "recent"; } })();
const FOLDER_COLORS = ["#4C6FFF", "#14A06B", "#E3832A", "#D9455F", "#8B5CF6", "#0EA5B7", "#6B7280"];
const byId = id => nodes.find(n => n.id === id);
const fmtDate = t => new Date(t || Date.now()).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });

export async function showHome() {
  nodes = await db.all("nodes");
  if (folder && !byId(folder)) folder = null;
  render();
  updateStorage(); updateDue();
  if (SYNC.dbx.connected() && Date.now() - SYNC.dbx.last() > 3 * 60000) doSync(true);
}

function kids(pid) { return nodes.filter(n => (n.parent || null) === pid); }
function descendants(id) { const out = []; const walk = p => { for (const n of kids(p)) { out.push(n); if (n.type === "folder") walk(n.id); } }; walk(id); return out; }
function pathOf(id) { const out = []; let n = byId(id); while (n) { out.unshift(n); n = n.parent ? byId(n.parent) : null; } return out; }
function sorted(list) {
  const f = list.filter(n => n.type === "folder"), files = list.filter(n => n.type !== "folder");
  const cmp = sort === "name" ? (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) : (a, b) => (b.updated || 0) - (a.updated || 0);
  return f.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).concat(files.sort(cmp));
}

function render() {
  // breadcrumbs --> Library > folder > subfolder
  const crumbs = $("#hCrumbs"); crumbs.innerHTML = "";
  const trail = folder ? pathOf(folder) : [];
  const crumb = (label, id, last) => el("button", { class: "crumb" + (last ? " on" : ""), onclick: () => { folder = id; query = ""; $("#hSearch").value = ""; render(); } , text: label });
  crumbs.append(crumb("Library", null, !trail.length));
  trail.forEach((n, i) => { crumbs.append(el("span", { class: "crumb-sep", text: "›" }), crumb(n.name, n.id, i === trail.length - 1)); });

  const title = $("#hTitle");
  title.textContent = query ? `Results for “${query}”` : folder ? byId(folder).name : "Library";
  const chips = $("#hFilters"); chips.innerHTML = "";
  for (const [v, label] of FILTERS) chips.append(el("button", { class: "chip", "aria-pressed": String(filter === v), text: label, onclick: () => { filter = v; render(); } }));
  const tags = allTags();
  if (tags.length) { chips.append(el("span", { class: "chip-sep" })); for (const t of tags) chips.append(el("button", { class: "chip tag", "aria-pressed": String(filter === "tag:" + t), text: "# " + t, onclick: () => { filter = filter === "tag:" + t ? "all" : "tag:" + t; render(); } })); }

  // recents --> last 8 files you opened
  const recent = $("#hRecent"); recent.innerHTML = "";
  if (!folder && !query && filter === "all") {
    const files = nodes.filter(n => n.type !== "folder").sort((a, b) => (b.opened || b.updated || 0) - (a.opened || a.updated || 0)).slice(0, 8);
    if (files.length >= 2) {
      recent.append(el("h2", { class: "sect", text: "Recently opened" }));
      const row = el("div", { class: "recent-row" });
      for (const n of files) row.append(card(n, true));
      recent.append(row);
    }
  }

  const grid = $("#hGrid"); grid.innerHTML = "";
  let list;
  if (query) { const q = query.toLowerCase(); list = sorted(nodes.filter(n => n.name.toLowerCase().includes(q) || (n.tags || []).some(t => t.toLowerCase().includes(q)) || (n.text || "").toLowerCase().includes(q))); }
  else list = sorted(filter === "all" ? kids(folder) : nodes.filter(n => n.type !== "folder" && (folder ? descendants(folder).includes(n) : true)));
  list = list.filter(matches);
  $("#hAllTitle").hidden = !(!folder && !query && list.length && recent.childElementCount);
  for (const n of list) grid.append(card(n));

  const empty = $("#hEmpty"); empty.innerHTML = ""; empty.hidden = list.length > 0;
  if (!list.length) {
    if (query) empty.append(el("p", { class: "empty-note", text: "Nothing matches that name." }));
    else if (filter !== "all") empty.append(el("p", { class: "empty-note", text: "Nothing of this kind here yet." }));
    else if (folder) empty.append(el("p", { class: "empty-note", text: "This folder is empty. Use New to add a canvas, notebook or PDF here." }));
    else empty.append(welcome());
  }
}
function welcome() {
  const opt = (ic, label, desc, fn) => el("button", { class: "welcome-opt", onclick: fn }, el("span", { class: "wo-ic", html: icon(ic) }), el("span", { class: "wo-tx" }, el("strong", { text: label }), el("small", { text: desc })));
  return el("div", { class: "welcome" },
    el("h2", { text: "Start your first page" }),
    el("p", { text: "Everything you make is saved on this iPad and works without internet." }),
    el("div", { class: "welcome-grid" },
      opt("canvas", "Infinite canvas", "Endless space to write, sketch and zoom", newCanvas),
      opt("notebook", "Notebook", "Pages with lines, grid or dots", newNotebook),
      opt("pdf", "Import a PDF", "Annotate lecture slides and readings", importPdf)));
}
function thumbFor(n) {
  const box = el("div", { class: "thumb t-" + n.type });
  if (n.type === "folder") {
    box.style.setProperty("--fc", n.color || FOLDER_COLORS[0]);
    box.innerHTML = `<svg viewBox="0 0 24 24" class="folder-glyph" aria-hidden="true"><path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h4.1l2.1 2.3h7.4A2.2 2.2 0 0 1 21 9.5v8.3a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.8z"/></svg>`;
    const count = kids(n.id).length;
    box.append(el("span", { class: "fcount", text: count === 1 ? "1 item" : `${count} items` }));
  } else if (n.thumb) {
    box.append(el("img", { src: n.thumb, alt: "", loading: "lazy", draggable: "false" }));
  } else box.append(el("span", { class: "thumb-ph", html: icon(n.type === "canvas" ? "canvas" : n.source === "pdf" ? "pdf" : "notebook") }));
  if (n.fav) box.append(el("span", { class: "fav-badge", "aria-label": "Favourite", html: icon("star") }));
  return box;
}
function metaFor(n) {
  if (n.type === "folder") return "Folder";
  const kind = n.type === "canvas" ? "Canvas" : n.source === "pdf" ? "PDF" : "Notebook";
  const tags = (n.tags || []).slice(0, 2).map(t => "#" + t).join(" ");
  let hit = "";
  if (query && n.text && !n.name.toLowerCase().includes(query.toLowerCase())) { const i = n.text.toLowerCase().indexOf(query.toLowerCase()); if (i >= 0) hit = " · “…" + n.text.slice(Math.max(0, i - 12), i + query.length + 18).replace(/\s+/g, " ") + "…”"; }
  return `${kind} · ${fmtDate(n.updated)}${tags ? " · " + tags : ""}${hit}`;
}
function card(n, compact) {
  const more = iconBtn("more", `Options for ${n.name}`, { class: "ib card-more" });
  more.addEventListener("click", e => { e.stopPropagation(); cardMenu(n, more); });
  const c = el("div", { class: "card" + (compact ? " compact" : "") + (n.type === "folder" ? " is-folder" : ""), role: "button", tabindex: "0", "data-id": n.id },
    thumbFor(n),
    el("div", { class: "card-info" },
      el("div", { class: "card-tx" }, el("strong", { text: n.name, title: n.name }), el("small", { text: metaFor(n) + (query && n.parent ? " · in " + (byId(n.parent)?.name || "") : "") })),
      more));
  c.addEventListener("click", () => openNode(n));
  c.addEventListener("keydown", e => { if (e.key === "Enter") openNode(n); });
  // long press --> opens the menu, same as on the iPad home screen
  let lp = 0;
  c.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") return; lp = setTimeout(() => { lp = -1; cardMenu(n, more); }, 550); });
  const cancel = () => { if (lp > 0) clearTimeout(lp); };
  c.addEventListener("pointerup", e => { cancel(); if (lp === -1) { e.preventDefault(); lp = 0; c.addEventListener("click", ev => ev.stopImmediatePropagation(), { once: true, capture: true }); } });
  c.addEventListener("pointermove", e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) cancel(); });
  c.addEventListener("pointercancel", cancel);
  c.addEventListener("contextmenu", e => { e.preventDefault(); cardMenu(n, more); });
  return c;
}
function cardMenu(n, anchor) {
  const items = [
    { label: "Open", icon: n.type === "folder" ? "folder" : "edit", action: () => openNode(n) },
    { label: "Rename", icon: "edit", action: () => renameNode(n) },
    { label: "Move to…", icon: "move", action: () => moveNode(n) }
  ];
  if (n.type === "folder") items.push({ label: "Colour", icon: "palette", action: () => colorNode(n) });
  else items.push({ label: n.fav ? "Remove from favourites" : "Add to favourites", icon: "star", action: async () => { n.fav = !n.fav; await save(n); render(); } },
    { label: "Tags…", icon: "tag", action: () => tagNode(n) },
    { label: "Share…", icon: "share", action: () => shareNode(n) }, { label: "Duplicate", icon: "copy", action: () => duplicateNode(n) });
  items.push("sep", { label: "Delete", icon: "trash", danger: true, action: () => deleteNode(n) });
  menu(anchor, items, { align: "right" });
}

// ---------- actions ----------
async function save(n) { n.meta = Date.now(); await db.put("nodes", n); const i = nodes.findIndex(x => x.id === n.id); if (i >= 0) nodes[i] = n; else nodes.push(n); }
async function openNode(n) {
  if (n.type === "folder") { folder = n.id; query = ""; $("#hSearch").value = ""; render(); window.scrollTo(0, 0); return; }
  n.opened = Date.now(); await save(n);
  try { history.replaceState(null, "", "#f=" + n.id); } catch (_) {}
  await editor.openFile(n, () => { try { history.replaceState(null, "", location.pathname); } catch (_) {} showHome(); });
}
export async function openById(id) { nodes = await db.all("nodes"); const n = byId(id); if (n && n.type !== "folder") { folder = n.parent || null; await openNode(n); return true; } return false; }
async function shareNode(n) {
  const how = await choiceDialog({
    title: `Share “${n.name}”`,
    options: [
      { value: "export", icon: "pdf", label: "PDF or picture", desc: "Choose PNG, JPG or PDF, the whole thing or just a part, and the quality." },
      { value: "bundle", icon: n.type === "canvas" ? "canvas" : "notebook", label: "Driftpad file", desc: "An editable copy, PDFs included, that someone else can open in Driftpad." }
    ]
  });
  if (how === "export") { await openNode(n); editor.openExport(); }
  else if (how === "bundle") {
    toast("Packing…", 20000);
    try { const { exportBundle } = await import("./share.js"); const blob = await exportBundle(n.id); toast("Ready", 900); await shareFiles([{ blob, name: safeName(n.name) + ".driftpad" }]); }
    catch (e) { toast("Couldn't pack that file: " + (e.message || e)); }
  }
}
async function importDriftpad() {
  const file = await pickFile(""); if (!file) return;
  try {
    const { importBundle } = await import("./share.js");
    const n = await importBundle(file, folder);
    nodes.push(n); render(); toast(`Imported “${n.name}”`);
  } catch (e) { toast(e.message || "That file couldn't be imported."); }
}
async function tagNode(n) {
  const cur = new Set(n.tags || []);
  const res = await modal((box, done) => {
    const inp = el("input", { class: "field", id: "tagNew", placeholder: "New tag, e.g. EECE 1070", maxlength: "40", autocapitalize: "off" });
    const list = el("div", { class: "tag-list" });
    const draw = () => { list.innerHTML = ""; for (const t of [...new Set([...allTags(), ...cur])].sort()) { const b = el("button", { class: "chip tag", "aria-pressed": String(cur.has(t)), text: "# " + t }); b.onclick = () => { cur.has(t) ? cur.delete(t) : cur.add(t); draw(); }; list.append(b); } if (!list.childElementCount) list.append(el("p", { class: "empty-note", text: "No tags yet. Type one below, e.g. a course code." })); };
    const add = () => { const v = inp.value.trim().replace(/^#/, ""); if (v) { cur.add(v); inp.value = ""; draw(); } };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });
    draw();
    box.append(el("h2", { text: `Tags for “${n.name}”` }), list, el("div", { class: "tag-add" }, inp, el("button", { class: "btn", text: "Add", onclick: add })),
      el("div", { class: "actions" }, el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }), el("button", { class: "btn primary", text: "Save", onclick: () => { add(); done([...cur]); } })));
  });
  if (!res) return;
  n.tags = res; await save(n); render();
}
async function renameNode(n) { const v = await promptDialog({ title: n.type === "folder" ? "Rename folder" : "Rename", value: n.name }); if (!v) return; n.name = v; await save(n); render(); }
async function colorNode(n) {
  const v = await modal((box, done) => {
    box.append(el("h2", { text: "Folder colour" }));
    const row = el("div", { class: "color-row" });
    for (const c of FOLDER_COLORS) row.append(el("button", { class: "sw big", "aria-label": c, "aria-pressed": String((n.color || FOLDER_COLORS[0]) === c), onclick: () => done(c) }, el("i", { style: { background: c } })));
    box.append(row, el("div", { class: "actions" }, el("button", { class: "btn", text: "Cancel", onclick: () => done(null) })));
  });
  if (v) { n.color = v; await save(n); render(); }
}
async function moveNode(n) {
  const banned = new Set([n.id, ...(n.type === "folder" ? descendants(n.id).map(d => d.id) : [])]);
  const target = await modal((box, done) => {
    box.append(el("h2", { text: `Move “${n.name}”` }));
    const list = el("div", { class: "tree" });
    const row = (label, id, depth) => el("button", { class: "tree-row" + ((n.parent || null) === id ? " on" : ""), style: { paddingLeft: 14 + depth * 22 + "px" }, onclick: () => done({ id }) },
      el("span", { html: icon(id ? "folder" : "notebook") }), el("span", { text: label }));
    list.append(row("Library (top level)", null, 0));
    const walk = (pid, depth) => { for (const f of sorted(kids(pid)).filter(k => k.type === "folder" && !banned.has(k.id))) { list.append(row(f.name, f.id, depth)); walk(f.id, depth + 1); } };
    walk(null, 1);
    box.append(list, el("div", { class: "actions" },
      el("button", { class: "btn", text: "New folder", onclick: async () => { const name = await promptDialog({ title: "New folder", value: "New folder", ok: "Create" }); if (name) { const f = { id: db.uid("f"), type: "folder", name, parent: null, created: Date.now(), updated: Date.now() }; await save(f); moveNode(n); } } }),
      el("button", { class: "btn", text: "Cancel", onclick: () => done(null) })));
  });
  if (!target) return;
  n.parent = target.id; await save(n); render();
  toast(`Moved to ${target.id ? byId(target.id).name : "Library"}`);
}
async function duplicateNode(n) {
  const c = await db.get("content", n.id);
  const copy = Object.assign({}, n, { id: db.uid("n"), name: n.name + " copy", created: Date.now(), updated: Date.now(), opened: 0 });
  if (c) await db.put("content", Object.assign({}, c, { id: copy.id }));
  await save(copy); render();
}
async function deleteNode(n) {
  const sub = n.type === "folder" ? descendants(n.id) : [];
  const files = sub.filter(s => s.type !== "folder").length;
  const ok = await confirmDialog({
    title: `Delete “${n.name}”?`,
    body: n.type === "folder" ? (sub.length ? `This also deletes the ${files} file${files === 1 ? "" : "s"} inside it. This can't be undone.` : "This can't be undone.") : "This can't be undone.",
    ok: "Delete", danger: true
  });
  if (!ok) return;
  for (const d of [n, ...sub]) { await db.del("nodes", d.id); if (d.type !== "folder") { await db.del("content", d.id); await STUDY.deleteCardsOf(d.id); } try { localStorage.removeItem("dp2:cam:" + d.id); } catch (_) {} }
  SYNC.noteDeleted([n, ...sub].map(d => d.id));
  nodes = nodes.filter(x => x.id !== n.id && !sub.includes(x));
  render(); db.collectGarbage().then(updateStorage);
}

const today = () => new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" });
async function createFile(type, name, content, extra = {}) {
  const n = Object.assign({ id: db.uid("n"), type, name, parent: folder, created: Date.now(), updated: Date.now() }, extra);
  await db.put("content", Object.assign({ id: n.id, v: 2, items: [], pages: [], blobs: [] }, content));
  await save(n);
  return n;
}
async function newFolder() {
  const name = await promptDialog({ title: "New folder", value: "", placeholder: "Folder name", ok: "Create" });
  if (!name) return;
  await save({ id: db.uid("f"), type: "folder", name, parent: folder, created: Date.now(), updated: Date.now(), color: FOLDER_COLORS[nodes.filter(x => x.type === "folder").length % FOLDER_COLORS.length] });
  render();
}
async function newCanvas() { const n = await createFile("canvas", `Canvas ${today()}`, {}); openNode(n); }
async function newNotebook() {
  const opts = await modal((box, done) => {
    const tplSel = el("select", { class: "field", id: "nbTpl" });
    for (const [v, label] of [["ruled", "Ruled"], ["narrow", "Narrow ruled"], ["grid", "Grid"], ["graph", "Graph paper"], ["dots", "Dots"], ["iso", "Isometric"], ["cornell", "Cornell notes"], ["music", "Music staff"], ["blank", "Blank"]]) tplSel.append(el("option", { value: v, text: label }));
    const tpl = { node: tplSel, value: () => tplSel.value };
    const ori = segmented("nbOri", [["portrait", "Portrait"], ["landscape", "Landscape"]], "portrait");
    const size = segmented("nbSize", [["a4", "A4"], ["letter", "US Letter"]], "a4");
    const name = el("input", { class: "field", id: "nbName", value: `Notebook ${today()}`, maxlength: "120" });
    box.append(el("h2", { text: "New notebook" }),
      el("label", { class: "flabel", for: "nbName", text: "Name" }), name,
      el("div", { class: "flabel", text: "Paper" }), tpl.node,
      el("div", { class: "flabel", text: "Orientation" }), ori.node,
      el("div", { class: "flabel", text: "Size" }), size.node,
      el("div", { class: "actions" },
        el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }),
        el("button", { class: "btn primary", text: "Create", onclick: () => done({ name: name.value.trim() || "Notebook", tpl: tpl.value(), ori: ori.value(), size: size.value() }) })));
  });
  if (!opts) return;
  let [w, h] = opts.size === "letter" ? [612, 792] : [595, 842];
  if (opts.ori === "landscape") [w, h] = [h, w];
  const pages = [0, 1, 2].map(() => ({ id: db.uid("p"), kind: "blank", w, h, rot: 0, tpl: opts.tpl }));
  const n = await createFile("doc", opts.name, { pages }, { source: "blank" });
  openNode(n);
}
async function importPdf() {
  const file = await pickFile("application/pdf,.pdf"); if (!file) return;
  toast("Reading PDF…", 20000);
  let res;
  try { res = await editor.storePdf(file); }
  catch (e) { console.error(e); toast("That PDF couldn't be opened. It may be damaged or password-protected."); return; }
  toast(`${res.sizes.length} page${res.sizes.length === 1 ? "" : "s"} ready`, 1200);
  const base = file.name.replace(/\.pdf$/i, "") || "Imported PDF";
  const how = await choiceDialog({
    title: `Open “${base}” as…`,
    options: [
      { value: "doc", icon: "pdf", label: "Document", desc: "Scroll through the pages and write or highlight directly on them. Add blank pages between slides." },
      { value: "canvas", icon: "canvas", label: "Infinite canvas", desc: "Lay the pages out on an endless board with room around them for notes and diagrams." }
    ]
  });
  if (!how) { db.collectGarbage(); return; }
  if (how === "doc") {
    const pages = res.sizes.map(([w, h], i) => ({ id: db.uid("p"), kind: "pdf", blob: res.id, index: i, w, h, rot: 0 }));
    const n = await createFile("doc", base, { pages, blobs: [res.id] }, { source: "pdf" });
    openNode(n);
  } else {
    const n = res.sizes.length, cols = n <= 2 ? n : n <= 8 ? 2 : 3, maxW = Math.max(...res.sizes.map(s => s[0])), gap = 40;
    const items = []; let rowY = 0, rowH = 0;
    res.sizes.forEach(([w, h], i) => {
      const col = i % cols; if (col === 0 && i) { rowY += rowH + gap; rowH = 0; }
      items.push({ id: db.uid("i"), t: "pdf", blob: res.id, page: i, w, h, ox: col * (maxW + gap) + (maxW - w) / 2 - (cols * (maxW + gap) - gap) / 2, oy: rowY, u: 1, rot: 0, z: i + 1 });
      rowH = Math.max(rowH, h);
    });
    const node = await createFile("canvas", base, { items, blobs: [res.id] }, { source: "pdf" });
    try { localStorage.setItem("dp2:cam:" + node.id, JSON.stringify({ cx: 0, cy: Math.min(rowY + rowH, 900) / 2, z: Math.min(innerWidth / (cols * (maxW + gap) + 120), 1.5), r: 0 })); } catch (_) {}
    openNode(node);
  }
}
function newMenu(anchor) {
  menu(anchor, [
    { label: "Infinite canvas", icon: "canvas", action: newCanvas },
    { label: "Notebook", icon: "notebook", action: newNotebook },
    { label: "Import PDF", icon: "pdf", action: importPdf },
    { label: "Import Driftpad file", icon: "download", action: importDriftpad },
    "sep",
    { label: "Folder", icon: "folder", action: newFolder }
  ], { align: "right" });
}
async function updateStorage() {
  const n = $("#hStorage"); if (!n) return;
  let txt = "";
  try { const est = await navigator.storage.estimate(); const mb = (est.usage || 0) / 1048576; txt = `${mb < 1 ? "<1" : Math.round(mb)} MB used on this device`; } catch (_) {}
  const lastB = (() => { try { return JSON.parse(localStorage.getItem("dp2:lastBackup") || "0"); } catch (_) { return 0; } })();
  const synced = SYNC.dbx.connected() ? SYNC.dbx.last() : 0;
  n.innerHTML = "";
  n.append(document.createTextNode(txt));
  if (synced) n.append(document.createTextNode(` · Synced with Dropbox ${fmtAgo(synced)}`));
  else if (nodes.some(x => x.type !== "folder")) {
    const old = !lastB || Date.now() - lastB > 7 * 864e5;
    n.append(document.createTextNode(lastB ? ` · Last backup ${fmtAgo(lastB)}` : " · Not backed up yet"));
    if (old) n.append(document.createTextNode(" · "), el("button", { class: "linkbtn", text: "Back up now", onclick: backupNow }));
  }
}
const fmtAgo = t => { const s2 = (Date.now() - t) / 1000; return s2 < 90 ? "just now" : s2 < 3600 ? `${Math.round(s2 / 60)} min ago` : s2 < 86400 ? `${Math.round(s2 / 3600)} h ago` : fmtDate(t); };
async function updateDue() {
  const b = $("#hDue"); if (!b) return;
  const due = (await STUDY.dueCards()).length;
  b.hidden = !due; b.textContent = due > 99 ? "99+" : String(due);
}
async function studyAll() {
  const due = await STUDY.dueCards();
  if (!due.length) { const all = (await STUDY.cardsFor()).length; toast(all ? "No cards due right now. Come back later." : "No flashcards yet. In a note, lasso something and tap Flashcard."); return; }
  STUDY.review(due, new Map(nodes.map(x => [x.id, x.name])), () => { updateDue(); if (SYNC.dbx.connected()) doSync(true); });
}
async function backupNow() {
  toast("Packing your library…", 60000);
  try {
    const blob = await SYNC.exportLibrary();
    toast("Backup ready", 1200);
    await shareFiles([{ blob, name: `Driftpad backup ${new Date().toISOString().slice(0, 10)}.driftpadlib` }]);
    updateStorage();
  } catch (e) { toast("Backup failed: " + (e.message || e)); }
}
async function restoreBackup() {
  const file = await pickFile(""); if (!file) return;
  const ok = await confirmDialog({ title: "Restore from backup?", body: "Notebooks from the backup are added. Ones you already have are only replaced if the backup's copy is newer. Nothing else is deleted.", ok: "Restore" });
  if (!ok) return;
  toast("Restoring…", 60000);
  try { const r = await SYNC.importLibrary(file); await showHome(); toast(`Restored: ${r.added} added, ${r.updated} updated, ${r.kept} already up to date`, 4000); }
  catch (e) { toast(e.message || "That backup couldn't be restored."); }
}
let syncBusy = false;
async function doSync(silent) {
  if (syncBusy) return; syncBusy = true;
  const st = $("#hStorage");
  try {
    const r = await SYNC.sync(t => { if (!silent && st) st.textContent = t; });
    nodes = await db.all("nodes"); render();
    if (!silent) toast(`Synced: ${r.pushed} sent, ${r.pulled} received${r.removed ? `, ${r.removed} removed` : ""}`, 2500);
  } catch (e) { if (!silent) toast("Sync failed: " + (e.message || e), 5000); }
  finally { syncBusy = false; updateStorage(); updateDue(); }
}
async function setupDropbox() {
  const key0 = SYNC.dbx.key();
  await modal((box, done) => {
    const key = el("input", { class: "field", id: "dbxKey", value: key0, placeholder: "App key", autocapitalize: "off", autocomplete: "off" });
    const code = el("input", { class: "field", id: "dbxCode", placeholder: "Paste the code Dropbox shows you", autocapitalize: "off", autocomplete: "off" });
    const status = el("p", { class: "help-text" });
    const open = el("button", { class: "btn", text: "1. Open Dropbox", onclick: async () => { if (!key.value.trim()) { status.textContent = "Paste your app key first."; return; } const url = await SYNC.authURL(key.value); window.open(url, "_blank", "noopener"); status.textContent = "Allow access in the Dropbox page, copy the code it shows, then paste it below."; } });
    const fin = el("button", { class: "btn primary", text: "2. Connect", onclick: async () => { status.textContent = "Connecting…"; try { await SYNC.finishAuth(code.value); done(true); toast("Dropbox connected. Syncing…"); doSync(false); } catch (e) { status.textContent = "Didn't work: " + (e.message || e) + ". Open Dropbox again to get a fresh code."; } } });
    box.append(el("h2", { text: "Sync with Dropbox" }),
      el("p", { text: "Keeps your notebooks, PDFs and flashcards the same on every device where you connect the same Dropbox. One-time setup, about 5 minutes:" }),
      el("ol", { class: "steps" },
        el("li", {}, "On a computer or here, open ", el("a", { href: "https://www.dropbox.com/developers/apps/create", target: "_blank", rel: "noopener", text: "dropbox.com/developers/apps/create" }), ". Choose ", el("b", { text: "Scoped access" }), " and ", el("b", { text: "App folder" }), ", give it any name (e.g. Driftpad-yourname) and create it."),
        el("li", {}, "In the app's ", el("b", { text: "Permissions" }), " tab, tick ", el("b", { text: "files.content.write" }), " and ", el("b", { text: "files.content.read" }), ", then Submit."),
        el("li", {}, "In the ", el("b", { text: "Settings" }), " tab, copy the ", el("b", { text: "App key" }), " and paste it here.")),
      el("label", { class: "flabel", for: "dbxKey", text: "App key" }), key, el("div", { class: "actions left" }, open),
      el("label", { class: "flabel", for: "dbxCode", text: "Code from Dropbox" }), code, status,
      el("div", { class: "actions" }, el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }), fin));
  });
  updateStorage();
}
function cloudMenu(anchor) {
  const items = [];
  if (SYNC.dbx.connected()) items.push({ label: "Sync now", icon: "cloud", action: () => doSync(false) }, { label: "Disconnect Dropbox", icon: "close", action: () => { SYNC.dbx.disconnect(); updateStorage(); toast("Dropbox disconnected. Your notes stay on this device."); } });
  else items.push({ label: "Sync with Dropbox…", icon: "cloud", action: setupDropbox });
  items.push("sep", { label: "Back up library to a file", icon: "share", action: backupNow }, { label: "Restore from a backup file", icon: "download", action: restoreBackup });
  menu(anchor, items, { align: "right" });
}
export function syncSoon() { if (SYNC.dbx.connected()) setTimeout(() => doSync(true), 1500); }

export function initHome() {
  $("#hNew").addEventListener("click", e => newMenu(e.currentTarget));
  $("#hStudy").addEventListener("click", studyAll);
  $("#hCloud").addEventListener("click", e => cloudMenu(e.currentTarget));
  window.addEventListener("online", () => { if (SYNC.dbx.connected() && !document.body.classList.contains("editing")) doSync(true); });
  $("#hSort").addEventListener("click", e => menu(e.currentTarget, [
    { label: (sort === "recent" ? "✓ " : "") + "Last edited", icon: "sort", action: () => { sort = "recent"; try { localStorage.setItem("dp2:sort", sort); } catch (_) {} render(); } },
    { label: (sort === "name" ? "✓ " : "") + "Name", icon: "sort", action: () => { sort = "name"; try { localStorage.setItem("dp2:sort", sort); } catch (_) {} render(); } },
    "sep",
    { label: "Appearance…", icon: "palette", action: () => modal((box, done) => { box.append(el("h2", { text: "Appearance" }), themeControls(), el("div", { class: "actions" }, el("button", { class: "btn primary", text: "Done", onclick: () => done() }))); }) }
  ], { align: "right" }));
  const s = $("#hSearch");
  s.addEventListener("input", () => { query = s.value.trim(); render(); });
  // install hint for Safari --> only shows if the app isn't on the home screen yet
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let dismissed = false; try { dismissed = localStorage.getItem("dp2:installHint") === "1"; } catch (_) {}
  if (ios && !standalone && !dismissed && !isNative()) {
    const b = $("#installHint"); b.hidden = false;
    $("#installX").addEventListener("click", () => { b.hidden = true; try { localStorage.setItem("dp2:installHint", "1"); } catch (_) {} });
  }
}
export const actions = { newCanvas, newNotebook, importPdf, newFolder };
