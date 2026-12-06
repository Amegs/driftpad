// Flashcards --> cards made from lassoed notes, reviewed with spaced repetition (SM-2)
import * as db from "./db.js";
import { $, el, icon, toast } from "./ui.js";

const DAY = 86400000;
export async function cardsFor(nodeId) { return (await db.all("cards")).filter(c => !nodeId || c.node === nodeId); }
export async function dueCards(nodeId) { const now = Date.now(); return (await cardsFor(nodeId)).filter(c => (c.due || 0) <= now).sort((a, b) => (a.due || 0) - (b.due || 0)); }
export async function addCard(nodeId, frontBlob, backBlob) {
  const card = { id: db.uid("c"), node: nodeId, front: frontBlob, back: backBlob || null, created: Date.now(), due: Date.now(), ivl: 0, ef: 2.5, reps: 0, lapses: 0 };
  await db.put("cards", card);
  return card;
}
export async function deleteCardsOf(nodeId) { for (const c of await cardsFor(nodeId)) await db.del("cards", c.id); }
// SM-2 grades --> 0 again, 1 hard, 2 good, 3 easy
export function schedule(card, grade) {
  const q = [1, 3, 4, 5][grade];
  card.updated = Date.now();
  if (q < 3) { card.reps = 0; card.ivl = 0; card.lapses = (card.lapses || 0) + 1; card.due = Date.now() + 60 * 1000 * 5; }
  else {
    card.reps = (card.reps || 0) + 1;
    card.ivl = card.reps === 1 ? 1 : card.reps === 2 ? (grade === 3 ? 4 : 3) : Math.round((card.ivl || 1) * card.ef * (grade === 1 ? 0.8 : grade === 3 ? 1.3 : 1));
    card.due = Date.now() + card.ivl * DAY;
  }
  card.ef = Math.max(1.3, (card.ef || 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return card;
}
const nextLabel = (card, grade) => { const c = schedule(Object.assign({}, card), grade); const d = c.due - Date.now(); return d < 3600000 ? `${Math.max(1, Math.round(d / 60000))} min` : d < DAY ? `${Math.round(d / 3600000)} h` : `${Math.round(d / DAY)} d`; };

async function blobURL(id) {
  if (!id) return null;
  const rec = await db.get("blobs", id); if (!rec) return null;
  return URL.createObjectURL(new Blob([rec.data], { type: rec.type || "image/png" }));
}

// Full screen review session. cards = array (already due), names = Map(nodeId → notebook name)
export async function review(cards, names = new Map(), onDone) {
  if (!cards.length) { toast("No cards are due. Nice work!"); return; }
  const ov = el("div", { class: "study", role: "dialog", "aria-label": "Study" });
  document.body.append(ov);
  let i = 0, done = 0, urls = [];
  const close = () => { for (const u of urls) URL.revokeObjectURL(u); ov.remove(); document.removeEventListener("keydown", key); onDone && onDone(done); };
  const key = e => { if (e.key === "Escape") close(); else if (e.key === " " && ov.querySelector(".st-show")) { e.preventDefault(); ov.querySelector(".st-show").click(); } else if (/^[1-4]$/.test(e.key) && ov.querySelector(".st-grades")) ov.querySelectorAll(".st-grade")[+e.key - 1].click(); };
  document.addEventListener("keydown", key);
  async function show() {
    if (i >= cards.length) {
      ov.innerHTML = "";
      ov.append(el("div", { class: "st-card st-end" }, el("h2", { text: "All done for now" }), el("p", { text: `You reviewed ${done} card${done === 1 ? "" : "s"}. They'll come back when it's time to see them again.` }), el("button", { class: "btn primary", text: "Close", onclick: close })));
      return;
    }
    const card = cards[i];
    const [fu, bu] = await Promise.all([blobURL(card.front), blobURL(card.back)]);
    urls.push(fu, bu);
    ov.innerHTML = "";
    const head = el("div", { class: "st-head" }, el("span", { text: `${i + 1} of ${cards.length}` + (names.get(card.node) ? ` · ${names.get(card.node)}` : "") }), el("button", { class: "ib", "aria-label": "Close", html: icon("close"), onclick: close }));
    const face = el("div", { class: "st-card" }, el("div", { class: "st-label", text: "Question" }), fu ? el("img", { src: fu, alt: "Question" }) : el("p", { text: "(missing picture)" }));
    const foot = el("div", { class: "st-foot" });
    const reveal = () => {
      face.append(el("div", { class: "st-divider" }), el("div", { class: "st-label", text: "Answer" }), bu ? el("img", { src: bu, alt: "Answer" }) : el("p", { class: "st-noans", text: "No answer saved for this card. Check it against your notes." }));
      foot.innerHTML = "";
      const grades = el("div", { class: "st-grades" });
      [["Again", "again"], ["Hard", "hard"], ["Good", "good"], ["Easy", "easy"]].forEach(([label, cls], g) => {
        grades.append(el("button", { class: "st-grade " + cls, onclick: async () => { schedule(card, g); await db.put("cards", card); done++; if (g === 0) cards.push(card); i++; show(); } }, el("strong", { text: label }), el("small", { text: nextLabel(card, g) })));
      });
      foot.append(grades);
    };
    foot.append(el("button", { class: "btn primary st-show", text: "Show answer", onclick: reveal }));
    ov.append(head, face, foot);
  }
  show();
}
