// Engineering tools --> matrices (RREF, inverse, determinant, eigenvalues), number bases, two's complement,
// bitwise ops, truth tables with K-map simplification, and solving drawn circuits. Everything comes with steps
import { toFrac, identify, realPolyRoots } from "./cas.js";
const M = () => window.math;
const step = (title, o = {}) => Object.assign({ title }, o);
const tiny = x => Math.abs(x) < 1e-10;

// ---------- numbers as text ----------
export function fr(x) {
  if (tiny(x)) return "0";
  const f = toFrac(x, 10000); if (f) return f[1] === 1 ? String(f[0]) : `${f[0]}/${f[1]}`;
  const e = identify(x); if (e) return e.plain.replace(/sqrt\((\d+)\)/g, "√$1").replace(/\*/g, "");
  return String(+x.toPrecision(8));
}
function frTex(x) {
  if (tiny(x)) return "0";
  const f = toFrac(x, 10000); if (f) return f[1] === 1 ? String(f[0]) : `${f[0] < 0 ? "-" : ""}\\frac{${Math.abs(f[0])}}{${f[1]}}`;
  const e = identify(x); if (e) return e.tex;
  return String(+x.toPrecision(8));
}
const pretty = s => s.replace(/-/g, "−");
const matStr = A => A.map(r => r.map(v => pretty(fr(v))).join("  ")).join("; ");
const matStep = (title, A, aug, extra = {}) => step(title, Object.assign({ mat: { rows: A.map(r => r.map(v => pretty(fr(v)))), aug } }, extra));
const toArr = v => { const a = M().isMatrix(v) ? v.toArray() : v; if (!Array.isArray(a)) throw new Error("That isn't a matrix"); return (Array.isArray(a[0]) ? a : [a]).map(r => r.map(x => { const n = typeof x === "number" ? x : Number(x); if (!isFinite(n)) throw new Error("Only real numbers in the matrix, please"); return n; })); };
const clone = A => A.map(r => r.slice());
const coefText = k => { const s = fr(Math.abs(k)); return s === "1" ? "" : (/[/]/.test(s) ? `(${s})` : s) + "·"; };

// ---------- matrices ----------
// Gauss-Jordan elimination, one step per column so the list stays readable
function rrefCore(A0, aug, steps, label = "") {
  const A = clone(A0), rows = A.length, cols = aug != null ? aug : A[0].length;
  let r = 0; const pivots = [];
  for (let c = 0; c < cols && r < rows; c++) {
    let p = -1;
    for (let i = r; i < rows; i++) if (Math.abs(A[i][c] - 1) < 1e-12) { p = i; break; } // a 1 already there --> fewer fractions
    if (p < 0) for (let i = r; i < rows; i++) if (!tiny(A[i][c])) { p = i; break; }
    if (p < 0) continue;
    const ops = [];
    if (p !== r) { [A[p], A[r]] = [A[r], A[p]]; ops.push(`R${r + 1} ↔ R${p + 1}`); }
    const piv = A[r][c];
    if (Math.abs(piv - 1) > 1e-12) { A[r] = A[r].map(v => v / piv); ops.push(`R${r + 1} → R${r + 1} ÷ ${pretty(fr(piv))}`); }
    for (let i = 0; i < rows; i++) {
      if (i === r || tiny(A[i][c])) continue;
      const k = A[i][c];
      A[i] = A[i].map((v, j) => v - k * A[r][j]);
      ops.push(`R${i + 1} → R${i + 1} ${k > 0 ? "−" : "+"} ${coefText(k)}R${r + 1}`);
    }
    for (const row of A) for (let j = 0; j < row.length; j++) if (tiny(row[j])) row[j] = 0;
    if (ops.length) steps.push(matStep(`Column ${c + 1}: ${ops.join(", ")}`, A, aug));
    pivots.push(c); r++;
  }
  return { A, pivots, rank: r };
}
export function rref(A0) {
  const A = toArr(A0), steps = [matStep("Start with the matrix", A)];
  const { A: R, rank } = rrefCore(A, null, steps);
  steps.push(matStep(`Reduced row echelon form (rank ${rank})`, R, null, { final: true }));
  return { ok: true, show: matStr(R), steps, value: R };
}
export function det(A0) {
  const A = toArr(A0), n = A.length;
  if (A.some(r => r.length !== n)) throw new Error("The determinant needs a square matrix");
  const steps = [matStep("Find the determinant", A)];
  let d;
  if (n === 1) d = A[0][0];
  else if (n === 2) {
    const [[a, b], [c, e]] = A; d = a * e - b * c;
    steps.push(step("Use ad − bc", { rule: "\\operatorname{det}=ad-bc", math: `(${frTex(a)})(${frTex(e)})-(${frTex(b)})(${frTex(c)})=${frTex(d)}` }));
  } else if (n === 3) {
    const minor = j => { const m = A.slice(1).map(r => r.filter((_, k) => k !== j)); return m[0][0] * m[1][1] - m[0][1] * m[1][0]; };
    const ms = [0, 1, 2].map(minor); d = A[0][0] * ms[0] - A[0][1] * ms[1] + A[0][2] * ms[2];
    steps.push(step("Expand along the first row", { rule: "a_{11}M_{11}-a_{12}M_{12}+a_{13}M_{13}", text: "Each M is the 2×2 determinant you get by crossing out that entry's row and column." }));
    [0, 1, 2].forEach(j => steps.push(matStep(`M1${j + 1} = ${pretty(fr(ms[j]))}`, A.slice(1).map(r => r.filter((_, k) => k !== j)))));
    steps.push(step("Put it together", { math: `${frTex(A[0][0])}(${frTex(ms[0])})-${frTex(A[0][1])}(${frTex(ms[1])})+${frTex(A[0][2])}(${frTex(ms[2])})=${frTex(d)}` }));
  } else {
    // bigger --> row reduce to a triangle, the determinant is the product of the diagonal (with a sign flip per swap)
    const U = clone(A); let sign = 1;
    for (let c = 0; c < n; c++) {
      let p = c; while (p < n && tiny(U[p][c])) p++;
      if (p === n) { d = 0; break; }
      if (p !== c) { [U[p], U[c]] = [U[c], U[p]]; sign = -sign; }
      for (let i = c + 1; i < n; i++) { const k = U[i][c] / U[c][c]; U[i] = U[i].map((v, j) => v - k * U[c][j]); }
    }
    steps.push(matStep("Row reduce to a triangle (adding multiples of rows doesn't change the determinant, swaps flip the sign)", U));
    if (d !== 0) d = sign * U.reduce((s, r, i) => s * r[i], 1);
    steps.push(step("Multiply the diagonal", { math: `\\det=${frTex(d)}` }));
  }
  if (tiny(d)) d = 0;
  steps.push(step("Answer", { math: `\\det A=${frTex(d)}`, final: true }));
  return { ok: true, show: pretty(fr(d)), value: d, steps };
}
export function inverse(A0) {
  const A = toArr(A0), n = A.length;
  if (A.some(r => r.length !== n)) throw new Error("Only square matrices have an inverse");
  const aug = A.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
  const steps = [matStep("Put the identity matrix next to it: [A | I]", aug, n)];
  const { A: R, rank } = rrefCore(aug, n, steps);
  if (rank < n) { steps.push(step("The left side can't become the identity, so A has no inverse", { text: "Its determinant is 0 (the matrix is singular).", final: true })); return { ok: false, show: "no inverse (singular)", steps }; }
  const inv = R.map(r => r.slice(n));
  steps.push(matStep("The left side is now the identity, so the right side is A⁻¹", inv, null, { final: true }));
  return { ok: true, show: matStr(inv), value: inv, steps };
}
// characteristic polynomial with Faddeev-LeVerrier --> coefficients of λⁿ + c1 λⁿ⁻¹ + … + cn
function charPoly(A) {
  const n = A.length, I = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
  const mul = (X, Y) => X.map((r, i) => Y[0].map((_, j) => r.reduce((s, v, k) => s + v * Y[k][j], 0)));
  let Mk = I.map(r => r.slice()), c = [1];
  for (let k = 1; k <= n; k++) {
    const AM = mul(A, Mk), ck = -AM.reduce((s, r, i) => s + r[i], 0) / k;
    c.push(ck); Mk = AM.map((r, i) => r.map((v, j) => v + (i === j ? ck : 0)));
  }
  return c; // highest power first
}
function nullSpace(B) {
  const steps = [], { A: R, pivots } = rrefCore(B, null, steps), n = B[0].length;
  const free = [...Array(n).keys()].filter(j => !pivots.includes(j));
  return free.map(f => { const v = new Array(n).fill(0); v[f] = 1; pivots.forEach((pc, r) => { v[pc] = -R[r][f]; }); const k = v.find(x => !tiny(x)); const scale = (() => { const fs = v.map(x => toFrac(x, 1000)).filter(Boolean); const l = fs.reduce((m, q) => m * q[1] / gcd(m, q[1]), 1); return l; })(); return v.map(x => (tiny(x * scale) ? 0 : x * scale)); });
}
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
export function eigen(A0) {
  const A = toArr(A0), n = A.length;
  if (A.some(r => r.length !== n)) throw new Error("Eigenvalues need a square matrix");
  if (n > 4) throw new Error("Steps go up to 4×4 matrices");
  const steps = [matStep("Find the eigenvalues and eigenvectors", A)];
  const c = charPoly(A);
  const polyTex = c.map((k, i) => { const p = n - i; if (tiny(k)) return ""; const s = k < 0 ? "-" : "+", a = Math.abs(k); return `${s}${a === 1 && p ? "" : frTex(a)}${p ? "\\lambda" + (p > 1 ? "^{" + p + "}" : "") : ""}`; }).join("").replace(/^\+/, "");
  steps.push(step("Set up the characteristic equation", { rule: "\\det(A-\\lambda I)=0", math: `${polyTex}=0` }));
  const roots = realPolyRoots(c.slice().reverse());
  if (!roots.length) {
    const e = M().eigs(A).values; const vals = (Array.isArray(e) ? e : e.toArray()).map(v => M().format(v, { precision: 5 }));
    steps.push(step("No real roots, so the eigenvalues are complex", { text: vals.join(", "), final: true }));
    return { ok: true, show: "λ = " + vals.join(", "), steps };
  }
  steps.push(step("Solve it for λ", { math: roots.map(r => `\\lambda=${frTex(r)}`).join(",\\ ") }));
  const vecs = [];
  for (const lam of roots) {
    const B = A.map((r, i) => r.map((v, j) => v - (i === j ? lam : 0)));
    const ns = nullSpace(B);
    vecs.push([lam, ns]);
    steps.push(matStep(`For λ = ${pretty(fr(lam))}, solve (A − λI)v = 0 (row reduce A − λI)`, B, null, { text: ns.length ? "Eigenvector" + (ns.length > 1 ? "s" : "") + ": " + ns.map(v => "(" + v.map(fr).join(", ") + ")").join(", ") : "" }));
  }
  if (roots.length < n) steps.push(step("Some eigenvalues are repeated or complex", { text: "Only the real ones are listed." }));
  steps.push(step("Answer", { text: vecs.map(([l, ns]) => `λ = ${pretty(fr(l))}: v = ${ns.map(v => "(" + v.map(x => pretty(fr(x))).join(", ") + ")").join(" or ")}`).join("\n"), final: true }));
  return { ok: true, show: "λ = " + roots.map(r => pretty(fr(r))).join(", "), steps };
}

// ---------- number bases ----------
const BASES = { bin: 2, binary: 2, oct: 8, octal: 8, dec: 10, decimal: 10, hex: 16, hexadecimal: 16 };
const PREFIX = { 2: "0b", 8: "0o", 16: "0x", 10: "" };
const SUBS = { 2: "₂", 8: "₈", 10: "₁₀", 16: "₁₆" };
const digits = (n, b) => n.toString(b).toUpperCase();
const group4 = s => s.replace(/\B(?=(\d{4})+(?!\d))/g, " ");
function readNumber(src, scope) {
  const s = String(src).trim();
  let m;
  if ((m = /^(-)?0b([01]+)$/i.exec(s))) return { n: (m[1] ? -1 : 1) * parseInt(m[2], 2), base: 2, txt: m[2] };
  if ((m = /^(-)?0x([0-9a-f]+)$/i.exec(s))) return { n: (m[1] ? -1 : 1) * parseInt(m[2], 16), base: 16, txt: m[2].toUpperCase() };
  if ((m = /^(-)?0o([0-7]+)$/i.exec(s))) return { n: (m[1] ? -1 : 1) * parseInt(m[2], 8), base: 8, txt: m[2] };
  const v = M().evaluate(s, scope ? new Map(scope) : {});
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n)) throw new Error("Base conversion works on whole numbers");
  return { n, base: 10, txt: String(Math.abs(n)) };
}
export function convertBase(src, target, scope) {
  const tb = BASES[target]; if (!tb) throw new Error("Use bin, oct, dec or hex");
  const { n, base, txt } = readNumber(src, scope), neg = n < 0, a = Math.abs(n);
  const steps = [step(`Convert ${neg ? "−" : ""}${txt}${SUBS[base]} to base ${tb}`)];
  const out = digits(a, tb), outShow = (neg ? "−" : "") + PREFIX[tb] + (tb === 2 ? group4(out) : out);
  if (base === tb) { steps.push(step("It's already in that base", { final: true })); return { ok: true, show: "= " + outShow, value: n, steps }; }
  if ((base === 2 && tb === 16) || (base === 16 && tb === 2) || (base === 2 && tb === 8) || (base === 8 && tb === 2)) {
    const k = base === 16 || tb === 16 ? 4 : 3;
    if (base === 2) {
      const padded = txt.padStart(Math.ceil(txt.length / k) * k, "0"), groups = padded.match(new RegExp(`.{${k}}`, "g"));
      steps.push(step(`Split the bits into groups of ${k} from the right`, { table: { head: groups, rows: [groups.map(g => digits(parseInt(g, 2), tb))] } }));
    } else {
      steps.push(step(`Each ${base === 16 ? "hex" : "octal"} digit becomes ${k} bits`, { table: { head: txt.split(""), rows: [txt.split("").map(d => parseInt(d, base).toString(2).padStart(k, "0"))] } }));
    }
  } else {
    if (base !== 10) {
      const ds = txt.split(""), terms = ds.map((d, i) => `${parseInt(d, base)}\\cdot ${base}^{${ds.length - 1 - i}}`), vals = ds.map((d, i) => parseInt(d, base) * Math.pow(base, ds.length - 1 - i)).filter(v => v);
      steps.push(step("Multiply each digit by its place value and add", { math: `${terms.join("+")}=${vals.join("+")}=${a}` }));
    }
    if (tb !== 10) {
      const rows = []; let q = a;
      if (q === 0) rows.push(["0 ÷ " + tb, "0", "0"]);
      while (q > 0) { rows.push([`${q} ÷ ${tb}`, String(Math.floor(q / tb)), digits(q % tb, tb)]); q = Math.floor(q / tb); }
      steps.push(step(`Keep dividing by ${tb} and write down the remainders`, { table: { head: ["Divide", "Quotient", "Remainder"], rows } }));
      steps.push(step("Read the remainders from bottom to top", { math: `${a}_{10}=${out}_{${tb}}` }));
    }
  }
  steps.push(step("Answer", { text: `${neg ? "−" : ""}${txt}${SUBS[base]} = ${outShow}`, final: true }));
  return { ok: true, show: "= " + outShow, value: n, steps };
}
export function twos(src, bitsArg, scope) {
  const s = String(src).trim(), steps = [];
  const bits0 = bitsArg != null ? Number(M().evaluate(String(bitsArg))) : null;
  const binLit = /^0b([01]+)$/i.exec(s);
  if (binLit && (bits0 == null || bits0 === binLit[1].length)) {
    // reading a two's complement pattern
    const b = binLit[1], w = b.length;
    steps.push(step(`Read ${group4(b)} as a ${w}-bit two's complement number`));
    if (b[0] === "0") { const v = parseInt(b, 2); steps.push(step("The first bit is 0, so it's positive: read it as normal binary", { math: `${v}` }), step("Answer", { text: String(v), final: true })); return { ok: true, show: "= " + v, value: v, steps }; }
    const flip = b.split("").map(c => (c === "1" ? "0" : "1")).join(""), mag = parseInt(flip, 2) + 1;
    steps.push(step("The first bit is 1, so it's negative. Flip every bit", { text: group4(flip) }), step("Add 1 to get the size", { text: `${group4(flip)} + 1 = ${group4(mag.toString(2).padStart(w, "0"))} = ${mag}` }), step("Answer", { text: "−" + mag, final: true }));
    return { ok: true, show: "= −" + mag, value: -mag, steps };
  }
  const { n } = readNumber(s, scope), w = bits0 || (n >= -128 && n <= 127 ? 8 : n >= -32768 && n <= 32767 ? 16 : 32);
  if (n < -Math.pow(2, w - 1) || n > Math.pow(2, w - 1) - 1) throw new Error(`${n} doesn't fit in ${w} bits (range ${-Math.pow(2, w - 1)} to ${Math.pow(2, w - 1) - 1})`);
  steps.push(step(`Write ${n} in ${w}-bit two's complement`, { text: `Range for ${w} bits: ${-Math.pow(2, w - 1)} to ${Math.pow(2, w - 1) - 1}` }));
  const pos = Math.abs(n).toString(2).padStart(w, "0");
  let res;
  if (n >= 0) { res = pos; steps.push(step("Positive numbers are just normal binary, padded with zeros", { text: group4(pos) })); }
  else {
    const flip = pos.split("").map(c => (c === "1" ? "0" : "1")).join("");
    res = (parseInt(flip, 2) + 1).toString(2).padStart(w, "0").slice(-w);
    steps.push(step(`Write ${Math.abs(n)} in binary`, { text: group4(pos) }), step("Flip every bit", { text: group4(flip) }), step("Add 1", { text: `${group4(flip)} + 1 = ${group4(res)}` }));
  }
  steps.push(step("Answer", { text: `${group4(res)}  (0x${parseInt(res, 2).toString(16).toUpperCase().padStart(w / 4, "0")})`, final: true }));
  return { ok: true, show: "= 0b" + group4(res), value: parseInt(res, 2), steps };
}
const BITOPS = { AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NAND: (a, b) => ~(a & b), NOR: (a, b) => ~(a | b), XNOR: (a, b) => ~(a ^ b) };
const BITRULE = { AND: "1 only when both bits are 1", OR: "1 when at least one bit is 1", XOR: "1 when the bits are different", NAND: "0 only when both bits are 1", NOR: "1 only when both bits are 0", XNOR: "1 when the bits are the same" };
export function bitwise(op, args, scope) {
  op = op.toUpperCase();
  const nums = args.map(a => readNumber(a, scope));
  if (op === "SHL" || op === "SHR") {
    const a = nums[0].n, k = nums[1] ? nums[1].n : 1, r = op === "SHL" ? a << k : a >> k, w = Math.max(8, Math.ceil(Math.max(a, r, 1).toString(2).length / 4) * 4);
    const steps = [step(`Shift ${op === "SHL" ? "left" : "right"} by ${k}`, { table: { head: ["", "bits"], rows: [["before", group4((a >>> 0).toString(2).padStart(w, "0").slice(-w))], ["after", group4((r >>> 0).toString(2).padStart(w, "0").slice(-w))]] }, text: op === "SHL" ? `Each shift left doubles the number: ${a} × 2^${k} = ${r}` : `Each shift right halves it (rounding down): ${a} ÷ 2^${k} = ${r}` }), step("Answer", { text: `${r}  (0b${group4((r >>> 0).toString(2))})`, final: true })];
    return { ok: true, show: `= ${r} (0b${group4((r >>> 0).toString(2))})`, value: r, steps };
  }
  if (op === "NOT") {
    const a = nums[0].n, w = nums[1] ? nums[1].n : Math.max(4, Math.ceil(a.toString(2).length / 4) * 4), mask = Math.pow(2, w) - 1, r = (~a) & mask;
    const A = a.toString(2).padStart(w, "0"), R = r.toString(2).padStart(w, "0");
    const steps = [step(`Flip every bit (${w} bits)`, { table: { head: ["", ...A.split("").map((_, i) => String(w - 1 - i))], rows: [["A", ...A.split("")], ["NOT A", ...R.split("")]] } }), step("Answer", { text: `0b${group4(R)} = ${r}`, final: true })];
    return { ok: true, show: `= 0b${group4(R)} (${r})`, value: r, steps };
  }
  const f = BITOPS[op]; if (!f) throw new Error("Unknown bit operation");
  const vals = nums.map(x => x.n), w = Math.max(4, ...vals.map(v => Math.ceil(Math.max(1, v).toString(2).length / 4) * 4)), mask = Math.pow(2, w) - 1;
  const r = vals.reduce((acc, v) => f(acc, v)) & mask;
  const rows = vals.map((v, i) => [String.fromCharCode(65 + i), ...v.toString(2).padStart(w, "0").split("")]);
  rows.push([op, ...r.toString(2).padStart(w, "0").split("")]);
  const steps = [step(`Line up the bits and ${op} each column (${BITRULE[op]})`, { table: { head: ["", ...[...Array(w).keys()].map(i => String(w - 1 - i))], rows } }), step("Answer", { text: `0b${group4(r.toString(2).padStart(w, "0"))} = ${r} = 0x${r.toString(16).toUpperCase()}`, final: true })];
  return { ok: true, show: `= 0b${group4(r.toString(2).padStart(w, "0"))} (${r})`, value: r, steps };
}

// ---------- logic: truth tables + K-maps ----------
// grammar: NOT (!, ~, ¬, not, postfix ') > AND (·, *, &, ∧, and, writing letters next to each other) > XOR (⊕, ^, xor) > OR (+, |, ∨, or); NAND, NOR, XNOR as words
function lexLogic(src) {
  const s = String(src).replace(/\s+/g, " ").trim(), toks = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " ") { i++; continue; }
    const w = /^(nand|nor|xnor|xor|and|or|not)\b/i.exec(s.slice(i));
    if (w) { toks.push({ t: "op", v: w[1].toUpperCase() }); i += w[1].length; continue; }
    if (/[A-Za-z]/.test(c)) { let name = c; i++; while (/[0-9_]/.test(s[i] || "")) name += s[i++]; toks.push({ t: "var", v: name }); continue; }
    if (c === "0" || c === "1") { toks.push({ t: "const", v: +c }); i++; continue; }
    if ("!~¬".includes(c)) { toks.push({ t: "op", v: "NOT" }); i++; continue; }
    if ("'’′".includes(c)) { toks.push({ t: "post" }); i++; continue; }
    if ("·*&∧.".includes(c)) { toks.push({ t: "op", v: "AND" }); i++; continue; }
    if ("+|∨".includes(c)) { toks.push({ t: "op", v: "OR" }); i++; continue; }
    if ("^⊕".includes(c)) { toks.push({ t: "op", v: "XOR" }); i++; continue; }
    if (c === "(" || c === ")") { toks.push({ t: c }); i++; continue; }
    throw new Error(`Can't read "${c}" in the logic expression`);
  }
  return toks;
}
function parseLogic(src) {
  const toks = lexLogic(src); let p = 0;
  const peek = () => toks[p], eat = () => toks[p++];
  const PREC = { OR: 1, NOR: 1, XOR: 2, XNOR: 2, AND: 3, NAND: 3 };
  const primary = () => {
    const t = eat(); if (!t) throw new Error("The logic expression ends too early");
    let node;
    if (t.t === "op" && t.v === "NOT") node = { op: "NOT", a: primary() };
    else if (t.t === "var") node = { v: t.v };
    else if (t.t === "const") node = { c: t.v };
    else if (t.t === "(") { node = expr(0); if (!peek() || peek().t !== ")") throw new Error("A bracket isn't closed"); eat(); }
    else throw new Error("Unexpected symbol in the logic expression");
    while (peek() && peek().t === "post") { eat(); node = { op: "NOT", a: node }; }
    return node;
  };
  const expr = minP => {
    let left = primary();
    for (;;) {
      const t = peek();
      let op = null;
      if (t && t.t === "op" && PREC[t.v]) op = t.v;
      else if (t && (t.t === "var" || t.t === "const" || t.t === "(" || (t.t === "op" && t.v === "NOT"))) op = "AND*"; // AB means A·B
      if (!op) break;
      const real = op === "AND*" ? "AND" : op, pr = PREC[real];
      if (pr < minP) break;
      if (op !== "AND*") eat();
      left = { op: real, a: left, b: expr(pr + 1) };
    }
    return left;
  };
  const tree = expr(0);
  if (p < toks.length) throw new Error("Couldn't read the whole logic expression");
  return tree;
}
function evalLogic(n, env) {
  if (n.c != null) return n.c;
  if (n.v != null) return env[n.v];
  const a = evalLogic(n.a, env); if (n.op === "NOT") return a ? 0 : 1;
  const b = evalLogic(n.b, env);
  switch (n.op) { case "AND": return a & b; case "OR": return a | b; case "XOR": return a ^ b; case "NAND": return (a & b) ? 0 : 1; case "NOR": return (a | b) ? 0 : 1; case "XNOR": return a ^ b ? 0 : 1; }
  return 0;
}
function varsOf(n, out = new Set()) { if (n.v != null) out.add(n.v); if (n.a) varsOf(n.a, out); if (n.b) varsOf(n.b, out); return out; }
// Quine-McCluskey --> prime implicants, then essential ones plus a greedy cover
function minimize(ones, dc, n) {
  if (!ones.length) return [];
  if (ones.length + dc.length === 1 << n) return ["-".repeat(n)];
  const bits = m => m.toString(2).padStart(n, "0");
  let groups = [...new Set([...ones, ...dc])].map(m => ({ s: bits(m), ms: [m] }));
  const primes = [];
  while (groups.length) {
    const next = new Map(), used = new Set();
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i].s, b = groups[j].s; let diff = -1, cnt = 0;
      for (let k = 0; k < n; k++) if (a[k] !== b[k]) { cnt++; diff = k; if (cnt > 1) break; }
      if (cnt === 1 && a[diff] !== "-" && b[diff] !== "-") {
        const s = a.slice(0, diff) + "-" + a.slice(diff + 1);
        if (!next.has(s)) next.set(s, { s, ms: [...new Set([...groups[i].ms, ...groups[j].ms])] });
        used.add(i); used.add(j);
      }
    }
    groups.forEach((g, i) => { if (!used.has(i) && !primes.some(p => p.s === g.s)) primes.push(g); });
    groups = [...next.values()];
  }
  const chosen = [], left = new Set(ones);
  for (const m of ones) { const cov = primes.filter(p => p.ms.includes(m)); if (cov.length === 1 && !chosen.includes(cov[0])) chosen.push(cov[0]); }
  for (const p of chosen) p.ms.forEach(m => left.delete(m));
  while (left.size) {
    let best = null, bc = -1;
    for (const p of primes) { const c = p.ms.filter(m => left.has(m)).length - p.s.split("").filter(ch => ch !== "-").length * 0.01; if (c > bc) { bc = c; best = p; } }
    chosen.push(best); best.ms.forEach(m => left.delete(m));
  }
  return chosen.map(p => p.s);
}
const termText = (s, vars) => s.split("").map((ch, i) => ch === "-" ? "" : vars[i] + (ch === "0" ? "'" : "")).join("") || "1";
const termTex = (s, vars) => s.split("").map((ch, i) => ch === "-" ? "" : ch === "0" ? `\\overline{${vars[i]}}` : vars[i]).join("") || "1";
const GRAY = n => n === 1 ? ["0", "1"] : n === 2 ? ["00", "01", "11", "10"] : [""];
export function truthTable(src) {
  let s = String(src).trim(), mins = null, nForced = null, outName = "Y";
  const eq = /^([A-Za-z]\w*)\s*=\s*(.+)$/.exec(s); if (eq) { outName = eq[1]; s = eq[2]; }
  const mm = /^(?:Σ|sum|m)\s*\(?\s*m?\s*\(([\d\s,]+)\)\s*\)?(?:\s*,?\s*(\d+)\s*(?:vars?|bits?))?$/i.exec(s);
  let vars, tree = null;
  if (mm) { mins = mm[1].split(/[\s,]+/).filter(Boolean).map(Number); const need = Math.max(1, Math.ceil(Math.log2(Math.max(...mins) + 1))); nForced = Math.max(need, mm[2] ? +mm[2] : need); vars = "ABCDEFGH".slice(0, nForced).split(""); }
  else { tree = parseLogic(s); vars = [...varsOf(tree)].sort(); }
  const fn = m => { if (!tree) return mins.includes(m) ? 1 : 0; const env = {}; vars.forEach((v, i) => { env[v] = (m >> (vars.length - 1 - i)) & 1; }); return evalLogic(tree, env); };
  return tableSteps(vars, fn, outName, tree ? "Work out the output for every input combination" : "Build the truth table from the minterms");
}
// a truth table for gates drawn on the canvas --> fn(m) gives the output for input combination m
export function truthFromFn(vars, fn, outName = "Y") { return tableSteps(vars, fn, outName, "Follow the signals through the gates for every input combination"); }
function tableSteps(vars, fn, outName, firstTitle) {
  const n = vars.length;
  if (n > 8) throw new Error("Up to 8 inputs");
  const rows = [], ones = [];
  for (let m = 0; m < 1 << n; m++) {
    const env = {}; vars.forEach((v, i) => { env[v] = (m >> (n - 1 - i)) & 1; });
    const y = fn(m);
    if (y) ones.push(m);
    rows.push([...vars.map(v => String(env[v])), String(y)]);
  }
  const steps = [step(firstTitle, { table: { head: [...vars, outName], rows: rows.slice(0, 64) } })];
  if (rows.length > 64) steps[0].text = `Showing the first 64 of ${rows.length} rows.`;
  steps.push(step("Write down the minterms (rows where the output is 1)", { math: ones.length ? `${outName}=\\sum m(${ones.join(",")})` : `${outName}=0` }));
  const terms = minimize(ones, [], n);
  if (n >= 2 && n <= 4) {
    const rv = vars.slice(0, Math.floor(n / 2)), cv = vars.slice(Math.floor(n / 2)), rg = GRAY(rv.length), cg = GRAY(cv.length);
    const head = [`${rv.join("")} \\ ${cv.join("")}`, ...cg], krows = rg.map(r => [r, ...cg.map(c => (ones.includes(parseInt(r + c, 2)) ? "1" : "0"))]);
    steps.push(step("Fill in the Karnaugh map (rows and columns in Gray code order)", { table: { head, rows: krows, kmap: true } }));
    steps.push(step("Circle the biggest groups of 1s (sizes 1, 2, 4, 8, they can wrap around the edges)", { text: terms.length ? terms.map(t => `${termText(t, vars)}  covers m(${[...Array(1 << n).keys()].filter(m => m.toString(2).padStart(n, "0").split("").every((ch, i) => t[i] === "-" || t[i] === ch)).join(",")})`).join("\n") : "No 1s at all." }));
  } else steps.push(step("Combine minterms that differ in one bit (Quine-McCluskey)", { text: terms.map(t => termText(t, vars)).join(", ") || "none" }));
  const sop = terms.length ? terms.map(t => termText(t, vars)).join(" + ") : "0", sopTex = terms.length ? terms.map(t => termTex(t, vars)).join("+") : "0";
  steps.push(step("Simplified expression", { math: `${outName}=${sopTex}`, final: true }));
  return { ok: true, show: `${outName} = ${sop}`, tex: `${outName}=${sopTex}`, steps, vars, ones, sop };
}

// ---------- drawn circuits --> nodal analysis ----------
const PREF = { p: 1e-12, n: 1e-9, u: 1e-6, "µ": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
export function parseValue(s) {
  const m = /^\s*(-?\d*\.?\d+(?:e-?\d+)?)\s*([pnuµmkKMG])?\s*(?:Ω|ohms?|V|A|F|H)?\s*$/i.exec(String(s || "").replace(/,/g, "."));
  if (!m) return null;
  const pre = m[2] ? (m[2] === "M" ? 1e6 : m[2] === "m" ? 1e-3 : PREF[m[2]] || PREF[m[2].toLowerCase()]) : 1;
  return parseFloat(m[1]) * pre;
}
export function eng(x, unit) {
  if (!isFinite(x)) return "—";
  if (tiny(x)) return "0 " + unit;
  const a = Math.abs(x), ps = [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
  const [k, p] = ps.find(([k]) => a >= k * 0.9995) || ps[ps.length - 1];
  return `${pretty(String(+(x / k).toPrecision(4)))} ${p}${unit}`;
}
// parts: [{ id, kind, label, value, a: nodeKey, b: nodeKey }] with nodes already merged; ground = node key or null
export function solveCircuit(parts, nodeNames, ground) {
  const steps = [], warn = [];
  const keys = [...new Set(parts.flatMap(p => [p.a, p.b]))];
  const gnd = ground != null ? ground : (parts.find(p => p.kind === "vsource" || p.kind === "battery") || {}).neg ?? keys[0];
  const others = keys.filter(k => k !== gnd), idx = new Map(others.map((k, i) => [k, i]));
  const name = k => k === gnd ? "0" : `V_{${nodeNames.get(k)}}`;
  steps.push(step("Find the nodes", { text: [`Ground (0 V): ${parts.filter(p => p.a === gnd || p.b === gnd).map(p => p.label || p.kind).join(", ") || "—"}`, ...others.map(k => `Node ${nodeNames.get(k)}: ${parts.filter(p => p.a === k || p.b === k).map(p => p.label || p.kind).join(", ")}`)].join("\n") }));
  const vs = parts.filter(p => p.kind === "vsource" || p.kind === "battery" || p.kind === "acsource");
  const N = others.length, S = vs.length, Mx = N + S;
  if (!N) return { ok: false, steps: [...steps, step("There's nothing to solve: everything is connected to one node", { final: true })] };
  const A = Array.from({ length: Mx }, () => new Array(Mx).fill(0)), z = new Array(Mx).fill(0);
  const eqs = new Map(others.map(k => [k, []]));
  for (const p of parts) {
    const ia = idx.get(p.a), ib = idx.get(p.b);
    if (p.kind === "resistor") {
      const g = 1 / p.value;
      if (ia != null) { A[ia][ia] += g; if (ib != null) A[ia][ib] -= g; eqs.get(p.a).push(`\\frac{${name(p.a)}-${name(p.b)}}{${engTex(p.value)}}`); }
      if (ib != null) { A[ib][ib] += g; if (ia != null) A[ib][ia] -= g; eqs.get(p.b).push(`\\frac{${name(p.b)}-${name(p.a)}}{${engTex(p.value)}}`); }
    } else if (p.kind === "isource") { // pushes current from a to b through itself --> leaves node a, enters node b
      if (ia != null) { z[ia] -= p.value; eqs.get(p.a).push(`${engTex(p.value)}`); }
      if (ib != null) { z[ib] += p.value; eqs.get(p.b).push(`-${engTex(p.value)}`); }
    }
  }
  vs.forEach((p, j) => {
    const r = N + j, ip = idx.get(p.pos), in_ = idx.get(p.neg);
    if (ip != null) { A[ip][r] += 1; A[r][ip] += 1; eqs.get(p.pos).push(`I_{${p.label || "V"}}`); }
    if (in_ != null) { A[in_][r] -= 1; A[r][in_] -= 1; eqs.get(p.neg).push(`-I_{${p.label || "V"}}`); }
    z[r] = p.value;
    if (p.kind === "acsource") warn.push(`${p.label || "AC source"} is treated as a DC source of ${eng(p.value, "V")} (this solver does DC only)`);
  });
  steps.push(step("Write KCL at each node: the currents leaving add up to 0", { rule: "\\sum I_{out}=0,\\quad I=\\frac{V_{a}-V_{b}}{R}", math: others.map(k => `${(eqs.get(k).join("+") || "0").replace(/\+-/g, "-")}=0`).join(",\\quad ") }));
  if (S) steps.push(step("Each voltage source fixes the difference between its two ends", { math: vs.map(p => `${name(p.pos)}-${name(p.neg)}=${engTex(p.value)}`).join(",\\quad ") }));
  let x;
  try { x = M().lusolve(A, z).map(r => Number(r[0])); } catch (_) { return { ok: false, steps: [...steps, step("These equations can't be solved", { text: "Usually a part isn't connected at one end, two voltage sources fight each other, or a node only touches current sources.", final: true })] }; }
  if (x.some(v => !isFinite(v))) return { ok: false, steps: [...steps, step("These equations can't be solved", { text: "Check that every part is connected at both ends.", final: true })] };
  const V = k => k === gnd ? 0 : x[idx.get(k)];
  steps.push(step("Solve the equations for the node voltages", { math: others.map(k => `${name(k)}=${engTex(V(k))}\\text{V}`).join(",\\quad ") }));
  const results = [];
  for (const p of parts) {
    if (p.kind === "resistor") { const v = V(p.a) - V(p.b), i = v / p.value; results.push({ id: p.id, text: `${eng(Math.abs(i), "A")} · ${eng(Math.abs(v), "V")}`, line: `${p.label || "R"}: V = ${eng(Math.abs(v), "V")}, I = ${eng(Math.abs(i), "A")}, P = ${eng(Math.abs(v * i), "W")}` }); }
    else if (vs.includes(p)) { const i = -x[N + vs.indexOf(p)]; results.push({ id: p.id, text: `${eng(Math.abs(i), "A")} · ${eng(i * p.value, "W")}`, line: `${p.label || "V"}: supplies ${eng(i, "A")} (P = ${eng(i * p.value, "W")})` }); }
    else if (p.kind === "isource") { const v = V(p.b) - V(p.a); results.push({ id: p.id, text: `${eng(v, "V")}`, line: `${p.label || "I"}: ${eng(p.value, "A")}, voltage across it ${eng(v, "V")}, P = ${eng(v * p.value, "W")}` }); }
  }
  steps.push(step("Find each part's current, voltage and power (Ohm's law: I = V/R)", { text: results.map(r => r.line).join("\n") }));
  if (warn.length) steps.push(step("Notes", { text: warn.join("\n") }));
  steps.push(step("Done", { text: "Tap Show on drawing to write these next to each part.", final: true }));
  return { ok: true, steps, results, nodeV: new Map(keys.map(k => [k, V(k)])) };
}
function engTex(x) { const s = eng(x, ""); return s.replace(/−/g, "-").replace(/ /g, "\\,").replace(/µ/g, "\\mu "); }
