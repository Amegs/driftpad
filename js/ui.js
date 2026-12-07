// Shared UI --> icons, dialogs, popover menus, toasts, file picking and sharing
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}

// Stroke icons (24×24), trusted constants only
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  pen: '<path d="M4 20l1.2-4.4L15.8 5a2.1 2.1 0 0 1 3 3L8.4 18.8z"/><path d="M13.8 7l3.2 3.2"/>',
  hl: '<path d="M9.5 14.5l7.8-9.6a1.8 1.8 0 0 1 2.6-.2l.4.4a1.8 1.8 0 0 1-.2 2.6l-9.6 7.8z"/><path d="M9.5 14.5l-1.7 1.7 1.7 1.7 1.7-1.7"/><path d="M7.8 16.2L4 20h5"/>',
  eraser: '<path d="M8.5 19.5L4.2 15.2a1.8 1.8 0 0 1 0-2.6l8.4-8.4a1.8 1.8 0 0 1 2.6 0l4.6 4.6a1.8 1.8 0 0 1 0 2.6l-8.1 8.1z"/><path d="M9 9.5l6 6M8.5 19.5H20"/>',
  shapes: '<rect x="3.5" y="11" width="9" height="9" rx="1.5"/><circle cx="16.5" cy="7.5" r="4"/>',
  lasso: '<path d="M12 4.5c4.4 0 8 2.3 8 5.2s-3.6 5.1-8 5.1c-1.3 0-2.6-.2-3.7-.6" stroke-dasharray="2.6 2.4"/><path d="M6.2 13.2C4.8 12.3 4 11.1 4 9.7 4 6.8 7.6 4.5 12 4.5"/><path d="M6.6 13.6c-.9 1.4-.4 3.6 1.6 5.4"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  laser: '<circle cx="8" cy="16" r="2.6"/><path d="M10 14l8.5-8.5M14 5.5h4.5V10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
  pages: '<rect x="4" y="3.5" width="7" height="9" rx="1.2"/><rect x="13" y="3.5" width="7" height="9" rx="1.2"/><rect x="4" y="14.5" width="7" height="6" rx="1.2"/><rect x="13" y="14.5" width="7" height="6" rx="1.2"/>',
  fit: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  rotate: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  folder: '<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  canvas: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7 14c2-4 4-4 5-1s3 3 5-1"/>',
  notebook: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 3v18M12 8h4M12 11.5h4"/>',
  pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 16.5h4"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 4 3.5 2.5-2 4.5 3.5"/>',
  page: '<path d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3z"/><path d="M12 9v6M9 12h6"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  paste: '<rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5V3.5h6v1M9 11h6M9 14.5h4"/>',
  front: '<rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".18"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.6 0-.9.7-1.6 1.7-1.6H17a3.5 3.5 0 0 0 3.5-3.5c0-4.3-3.8-7.6-8.5-7.6z"/><circle cx="7.8" cy="11" r="1.1" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1.1" fill="currentColor"/><circle cx="15" cy="7.8" r="1.1" fill="currentColor"/>',
  share: '<path d="M12 3.5v11M8 7l4-4 4 4"/><path d="M6 11v8.5h12V11"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  edit: '<path d="M4 20l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L8 19z"/>',
  move: '<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M10 13.5h6M13.5 11l2.5 2.5-2.5 2.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  magnet: '<path d="M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4z"/><path d="M6 8h4M14 8h4"/>',
  straight: '<path d="M4 18L20 6"/><circle cx="4" cy="18" r="1.6" fill="currentColor"/><circle cx="20" cy="6" r="1.6" fill="currentColor"/>',
  fill: '<path d="M6 10l6-6 7 7-6 6a2 2 0 0 1-2.8 0L6 12.8a2 2 0 0 1 0-2.8z"/><path d="M5 13h13" /><path d="M19.5 15.5s1.5 1.8 1.5 2.8a1.5 1.5 0 0 1-3 0c0-1 1.5-2.8 1.5-2.8z" fill="currentColor"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.4"/>',
  bookmark: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>',
  cards: '<rect x="3.5" y="6" width="13" height="14" rx="2"/><path d="M7.5 6V5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 20.5 5v11a1.5 1.5 0 0 1-1.5 1.5h-2.5"/>',
  backtrack: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/>',
  circuit: '<path d="M2.5 12h4l1.5-3.5 2.5 7 2.5-7 2.5 7 1.5-3.5h4.5"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.4 4.6 4.6 0 0 0 7 18.5z"/>',
  practice: '<path d="M4 19.5V8l8-4.5L20 8v11.5"/><path d="M9 19.5v-6h6v6"/>',
  sort: '<path d="M7 5v14M4 16l3 3 3-3M14 7h6M14 12h4.5M14 17h3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M4 4l16 16M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6.3 7.6C3.9 9.3 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1"/>',
  unlock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2"/>',
  layers: '<path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12l8.5 4.5 8.5-4.5"/><path d="M3.5 16l8.5 4.5 8.5-4.5"/>',
  ruler: '<rect x="2.8" y="8" width="18.4" height="8" rx="1.6" transform="rotate(-30 12 12)"/><path d="M8.6 9.2l1.2 2M11.4 7.6l1.6 2.8M14.2 6l1.2 2" transform="translate(-1.2 1.6)"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  math: '<path d="M2.5 13.5h2.6l2.6 6.5L12.4 4H21"/><path d="M14.5 11.5l5 6M19.5 11.5l-5 6"/>',
  graph: '<path d="M4 3.5v16.5h16.5"/><path d="M6.5 16c2.5-7 5-9.5 7-5.5s3.5 3 5.5-3.5"/>',
  tape: '<rect x="2.8" y="8" width="18.4" height="8" rx="2" transform="rotate(-12 12 12)"/><path d="M8 8.6l-1.6 7.6M12.4 7.7l-1.6 7.6M16.8 6.8l-1.6 7.6" transform="rotate(-12 12 12) translate(.6 0)"/>',
  sticky: '<path d="M5 4.5h14v9.5l-5.5 5.5H5z"/><path d="M13.5 19.5V14h5.5"/><path d="M8 9h8M8 12h5"/>',
  picker: '<path d="M14.6 4.4a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3l-1.8 1.8-5-5z"/><path d="M12.8 6.2l5 5"/><path d="M15.3 8.7L7 17l-2.5.6.6-2.5 8.3-8.3"/><path d="M4.5 19.5l1-1"/>',
  protractor: '<path d="M2.5 17.5a9.5 9.5 0 0 1 19 0z"/><path d="M7.5 17.5a4.5 4.5 0 0 1 9 0"/><path d="M12 17.5l4.8-7.5"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><path d="M16.75 13.5v6.5M13.5 16.75H20"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>',
  "pen-fountain": '<path d="M14.2 4.2l5.6 5.6"/><path d="M12.6 5.8l5.6 5.6-4.2 2.4-4.9 5-4.6 1.4 1.4-4.6 5-4.9z"/><path d="M4.8 19.2l4.6-4.6"/><circle cx="11.3" cy="12.7" r="1.2"/>',
  "pen-ball": '<path d="M15.8 3.6l4.6 4.6L9.8 18.8l-4.6-4.6z"/><path d="M5.2 14.2l-1.6 6.2 6.2-1.6"/><path d="M13.3 6.1l4.6 4.6"/><circle cx="4.4" cy="19.6" r=".9" fill="currentColor" stroke="none"/>',
  "pen-brush": '<path d="M20.2 3.8c-3.3.7-7.8 4.9-9.6 7.6l2 2c2.7-1.8 6.9-6.3 7.6-9.6z"/><path d="M10.4 11.6c-2.6-.2-4.4 1.6-4.6 4-.1 1.6-.9 2.9-2.3 3.9 3.6.4 7.8-.6 8.9-5.9"/>',
  "pen-pencil": '<path d="M16.2 3.6l4.2 4.2L9 19.2l-5.4 1.2 1.2-5.4z"/><path d="M13.8 6l4.2 4.2"/><path d="M4.8 15l4.2 4.2"/><path d="M3.6 20.4l1.9-.4-1.5-1.5z" fill="currentColor"/>',
  "pen-marker": '<path d="M14.6 3.6l5.8 5.8-6.2 6.2-5.8-5.8z"/><path d="M8.4 9.8l-2.6 6 2.4 2.4 6-2.6"/><path d="M5.8 15.8l-2.3 4.7 4.7-2.3"/>',
  // shapes
  "sh-line": '<path d="M5 19L19 5"/>',
  "sh-arrow": '<path d="M5 19L19 5M10.5 5H19v8.5"/>',
  "sh-arrow2": '<path d="M5 19L19 5M11.5 5H19v7.5M12.5 19H5v-7.5"/>',
  "sh-rect": '<rect x="4" y="6" width="16" height="12"/>',
  "sh-round": '<rect x="4" y="6" width="16" height="12" rx="3.5"/>',
  "sh-ellipse": '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  "sh-triangle": '<path d="M12 4.5L20.5 19h-17z"/>',
  "sh-diamond": '<path d="M12 3.5l8.5 8.5-8.5 8.5L3.5 12z"/>',
  "sh-star": '<path d="M12 3.5l2.6 5.4 5.9.7-4.4 4 1.2 5.9L12 16.6l-5.3 2.9 1.2-5.9-4.4-4 5.9-.7z"/>',
  "sh-hexagon": '<path d="M7.5 4.5h9L21 12l-4.5 7.5h-9L3 12z"/>'
};
export function icon(name, cls = "i") {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ""}</svg>`;
}
export function iconBtn(name, label, attrs = {}) {
  return el("button", Object.assign({ class: "ib", "aria-label": label, title: label, html: icon(name) }, attrs));
}

// ---- toasts -----------------------------------------------------------------------
let toastTimer = 0;
export function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.classList.remove("show"); setTimeout(() => (t.hidden = true), 250); }, ms);
}

// ---- modal dialogs ------------------------------------------------------------------
let modalResolve = null;
function closeModal(value) {
  const m = $("#modal"); m.hidden = true; m.innerHTML = "";
  const r = modalResolve; modalResolve = null; if (r) r(value);
}
export function modal(build) {
  if (modalResolve) closeModal(null);
  return new Promise(resolve => {
    modalResolve = resolve;
    const m = $("#modal"); m.innerHTML = "";
    const box = el("div", { class: "dialog", role: "dialog", "aria-modal": "true" });
    m.append(box); m.hidden = false;
    build(box, closeModal);
    m.onclick = e => { if (e.target === m) closeModal(null); };
    setTimeout(() => { const f = box.querySelector("[autofocus]") || box.querySelector("input,button.primary"); f && f.focus(); }, 30);
  });
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && modalResolve) { e.stopPropagation(); closeModal(null); } }, true);

export function confirmDialog({ title, body, ok = "OK", danger = false }) {
  return modal((box, done) => {
    box.append(el("h2", { text: title }));
    if (body) box.append(el("p", { text: body }));
    box.append(el("div", { class: "actions" },
      el("button", { class: "btn", text: "Cancel", onclick: () => done(false) }),
      el("button", { class: "btn " + (danger ? "danger" : "primary"), text: ok, onclick: () => done(true) })));
  });
}
export function promptDialog({ title, value = "", ok = "Save", placeholder = "" }) {
  return modal((box, done) => {
    const inp = el("input", { class: "field", id: "prompt-field", value, placeholder, maxlength: "120", autofocus: true });
    const submit = () => { const v = inp.value.trim(); done(v || null); };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
    box.append(el("h2", { text: title }), inp, el("div", { class: "actions" },
      el("button", { class: "btn", text: "Cancel", onclick: () => done(null) }),
      el("button", { class: "btn primary", text: ok, onclick: submit })));
    setTimeout(() => { inp.focus(); inp.select(); }, 40);
  });
}
// options = [{value, label, desc, icon}]
export function choiceDialog({ title, body, options }) {
  return modal((box, done) => {
    box.append(el("h2", { text: title }));
    if (body) box.append(el("p", { text: body }));
    const list = el("div", { class: "choices" });
    for (const o of options) list.append(el("button", { class: "choice", onclick: () => done(o.value) },
      el("span", { class: "choice-ic", html: icon(o.icon || "page") }),
      el("span", { class: "choice-tx" }, el("strong", { text: o.label }), o.desc ? el("small", { text: o.desc }) : null)));
    box.append(list, el("div", { class: "actions" }, el("button", { class: "btn", text: "Cancel", onclick: () => done(null) })));
  });
}
// segmented control helper --> returns {node, value()}
export function segmented(id, options, value, onChange) {
  let cur = value;
  const node = el("div", { class: "seg", id, role: "radiogroup" });
  const render = () => node.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === cur)));
  for (const [v, label] of options) node.append(el("button", { "data-v": v, text: label, type: "button", onclick: () => { cur = v; render(); onChange && onChange(v); } }));
  render();
  return { node, value: () => cur, set: v => { cur = v; render(); } };
}

// ---- popover menu ------------------------------------------------------------------
let openMenu = null;
export function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
// items = [{label, icon, danger, action, disabled}] or "sep"
export function menu(anchor, items, opts = {}) {
  closeMenu();
  const m = el("div", { class: "menu", role: "menu" });
  for (const it of items) {
    if (it === "sep") { m.append(el("div", { class: "menu-sep" })); continue; }
    m.append(el("button", { class: "menu-item" + (it.danger ? " danger" : ""), role: "menuitem", disabled: it.disabled,
      onclick: e => { e.stopPropagation(); closeMenu(); it.action && it.action(); } },
      it.icon ? el("span", { html: icon(it.icon) }) : null, el("span", { text: it.label })));
  }
  document.body.append(m); openMenu = m;
  const r = anchor.getBoundingClientRect(), mr = m.getBoundingClientRect();
  let x = opts.align === "right" ? r.right - mr.width : r.left, y = r.bottom + 6;
  if (y + mr.height > innerHeight - 8) y = Math.max(8, r.top - mr.height - 6);
  m.style.left = Math.max(8, Math.min(x, innerWidth - mr.width - 8)) + "px";
  m.style.top = y + "px";
  return m;
}
document.addEventListener("pointerdown", e => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }, true);

// ---- files -----------------------------------------------------------------------------
export function pickFile(accept, multiple = false, capture = null) {
  return new Promise(resolve => {
    const inp = el("input", { type: "file", accept: accept || null, style: { position: "fixed", left: "-1000px" } });
    if (capture) inp.setAttribute("capture", capture); // "environment" --> opens the back camera straight away
    if (multiple) inp.multiple = true;
    inp.addEventListener("change", () => { resolve(multiple ? [...inp.files] : inp.files[0] || null); inp.remove(); });
    inp.addEventListener("cancel", () => { resolve(multiple ? [] : null); inp.remove(); });
    document.body.append(inp); inp.click();
  });
}
export const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
function blobToBase64(blob) {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] || ""); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
}
// Share one or more files --> iPad share sheet (AirDrop, Files, Mail, Messages…), or a download if that's not available
// files = [{ blob, name }]
export async function shareFiles(files) {
  if (!files.length) return false;
  if (isNative()) {
    const Filesystem = (window.capacitorFilesystemPluginCapacitor && window.capacitorFilesystemPluginCapacitor.Filesystem) || window.Capacitor.Plugins.Filesystem;
    const Share = (window.capacitorShare && window.capacitorShare.Share) || window.Capacitor.Plugins.Share;
    const uris = [];
    for (const f of files) {
      const res = await Filesystem.writeFile({ path: f.name, data: await blobToBase64(f.blob), directory: "CACHE" });
      uris.push(res.uri);
    }
    try { await Share.share({ title: files[0].name, files: uris }); return true; }
    catch (e) { return false; } // closed the share sheet --> not an error
  }
  const list = files.map(f => new File([f.blob], f.name, { type: f.blob.type || "application/octet-stream" }));
  try {
    if (navigator.canShare && navigator.canShare({ files: list })) { await navigator.share({ files: list }); return true; }
  } catch (e) { if (e && e.name === "AbortError") return false; }
  for (const f of files) {
    const url = URL.createObjectURL(f.blob);
    const a = el("a", { href: url, download: f.name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return true;
}
export const shareFile = (blob, filename) => shareFiles([{ blob, name: filename }]);
export const safeName = s => (s || "Untitled").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80);
