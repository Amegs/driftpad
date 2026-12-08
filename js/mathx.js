// Math engine --> evaluates math blocks (variables, functions, units, matrices), solves equations
// and systems, checks each step against the one above, fits curves and plots graphs
// Runs fully offline on top of math.js
import * as CAS from "./cas.js";
import * as ENG from "./eng.js";
const M = () => window.math;
export const ready = () => !!window.math;
export { CAS };
// answer format used while a block is evaluated --> { mode: auto | exact | decimal | fixed | sig | sci | eng | frac | mixed, digits }
let FMT = { mode: "auto", digits: 4 };
export const FORMATS = CAS.FORMATS;

// ---------- input normalisation (handwriting via Scribble + the math keyboard) ----------
const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-", "ⁿ": "n", "ˣ": "x", "ʸ": "y" };
const FNS = "sin|cos|tan|sec|csc|cot|asin|acos|atan|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|sqrt|abs";
export function normalize(src) {
  let s = String(src || "").trim();
  s = s.replace(/[−–—]/g, "-").replace(/[×·∙⋅]/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/θ/g, "theta")
    .replace(/∞/g, "Infinity").replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/≠/g, "!=")
    .replace(/√\s*\(/g, "sqrt(").replace(/√\s*([a-zA-Z0-9.]+)/g, "sqrt($1)").replace(/∛\s*\(/g, "cbrt(")
    .replace(/°/g, " deg").replace(/∫/g, "integral").replace(/\barc(sin|cos|tan)\b/g, "a$1")
    .replace(/Ω/g, "ohm").replace(/[µμ](?=[a-zA-Z])/g, "u").replace(/ε0|ε₀/g, "eps0").replace(/[μµ]0|[μµ]₀/g, "mu0");
  // parallel resistors --> R1 ∥ R2 (or ||) becomes par(R1, R2)
  for (let k = 0; k < 6 && /∥|\|\|/.test(s); k++) s = s.replace(/([\w.]+(?:\s+[a-zA-Z]+\b)?)\s*(?:∥|\|\|)\s*([\w.]+(?:\s+[a-zA-Z]+\b)?)/, "par($1, $2)");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸ]+/g, m => "^(" + [...m].map(c => SUP[c]).join("") + ")");
  s = s.replace(new RegExp(`\\b(${FNS})\\s+([a-zA-Z0-9.]+(?:\\^[a-zA-Z0-9.]+)?)`, "g"), "$1($2)");
  s = s.replace(/\blog\s*\(/g, "log10(").replace(/\bln\s*\(/g, "log(");
  s = intText(s);
  return s;
}
// "integral x^2 dx", "integral_0^1 x^2 dx", "integrate sin(x) dx" --> integral(x^2, x) / integral(x^2, x, 0, 1)
function intText(s) {
  const m = /^(?:integral|integrate)\s*(?:_\s*(\([^)]*\)|[^\s^]+)\s*\^\s*(\([^)]*\)|\S+?)\s+|\s+|(?=\())(.+?)\s*\*?\s*d([a-zA-Z])\s*$/.exec(s);
  if (!m || /^integral\s*\(.*,/.test(s)) return s;
  const strip = t => t && t.replace(/^\((.*)\)$/, "$1");
  return m[1] != null ? `integral(${m[3]}, ${m[4]}, ${strip(m[1])}, ${strip(m[2])})` : `integral(${m[3]}, ${m[4]})`;
}
// Pretty display for the canvas --> superscripts, √, ·, π …
const TO_SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "n": "ⁿ", "x": "ˣ", "y": "ʸ", "i": "ⁱ" };
export function pretty(src) {
  let s = String(src || "");
  // integral(f, x, a, b) --> ∫₀¹ f dx style for the canvas
  const tc = topCall(s.trim());
  if (tc && tc.name === "integral" && tc.args.length >= 2) { const [f, v, a, b] = tc.args.map(x => x.trim()); return a != null ? `∫[${pretty(a)}→${pretty(b)}] ${pretty(f)} d${v}` : `∫ ${pretty(f)} d${v}`; }
  if (tc && tc.name === "limit" && tc.args.length === 3) { const [f, v, a] = tc.args.map(x => x.trim()); return `lim ${v}→${pretty(a)} ${pretty(f)}`; }
  const sup = (m, g) => [...g].every(c => TO_SUP[c]) ? [...g].map(c => TO_SUP[c]).join("") : m;
  s = s.replace(/\s*\^\s*\((-?[0-9n]+|[xyi])\)/g, sup).replace(/\s*\^\s*(-?[0-9]+|[nxyi])(?![\w(])/g, sup);
  s = s.replace(/\bsqrt\s*\(/g, "√(").replace(/\bpi\b/g, "π").replace(/\btheta\b/g, "θ").replace(/\s*\*\s*/g, "·")
    .replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/!=/g, "≠").replace(/(\d)\s*-\s*/g, "$1 − ").replace(/\bInfinity\b/g, "∞")
    .replace(/\blog10\(/g, "log(").replace(/\bintegral\b/g, "∫");
  return s;
}

// ---------- parsing helpers ----------
function topLevelSplit(s, seps) { // split on separators that are outside brackets
  const out = []; let depth = 0, cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth--;
    if (depth === 0 && seps.includes(c)) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur); return out;
}
export function splitRelation(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth--;
    if (depth) continue;
    const two = s.slice(i, i + 2);
    if (["<=", ">=", "!=", "=="].includes(two)) return { lhs: s.slice(0, i).trim(), op: two === "==" ? "=" : two, rhs: s.slice(i + 2).trim() };
    if (c === "=" || c === "<" || c === ">") return { lhs: s.slice(0, i).trim(), op: c, rhs: s.slice(i + 1).trim() };
  }
  return null;
}
const CONSTS = new Set(["pi", "e", "i", "Infinity", "NaN", "true", "false", "phi", "tau", "E", "PI", "deg", "rad", "to", "in", "eps0", "mu0", "qe", "kB", "c0", "hP", "NA"]);
export function freeSymbols(expr, scope) {
  const m = M(), out = new Set();
  let node; try { node = typeof expr === "string" ? m.parse(expr) : expr; } catch (_) { return out; }
  const bound = new Set();
  node.traverse(n => { if (n.isFunctionNode && ["integral", "limit", "series"].includes(n.fn.name) && n.args[1] && n.args[1].isSymbolNode && n.args.length >= 3) bound.add(n.args[1].name); });
  node.traverse((n, path, parent) => {
    if (!n.isSymbolNode) return;
    if (parent && parent.isFunctionNode && path === "fn") return;
    const name = n.name;
    if (CONSTS.has(name) || bound.has(name) || (scope && scope.has(name))) return;
    if (typeof m[name] === "function" || typeof m[name] === "number") return;
    try { if (m.Unit.isValuelessUnit(name)) return; } catch (_) {}
    out.add(name);
  });
  return out;
}

// ---------- numbers ----------
function niceFraction(x) {
  if (!isFinite(x) || Math.abs(x - Math.round(x)) < 1e-10) return null;
  try { const f = M().fraction(x); if (Number(f.d) <= 1000 && Math.abs(Number(f.s * f.n) / Number(f.d) - x) < 1e-10) return `${f.s < 0 ? "−" : ""}${f.n}/${f.d}`; } catch (_) {}
  return null;
}
export function fmtNum(x) {
  if (typeof x !== "number") return fmt(x);
  if (Number.isNaN(x)) return "undefined";
  if (!isFinite(x)) return x > 0 ? "∞" : "−∞";
  return CAS.formatNumber(x, FMT);
}
function prettyUnit(t) { return t.replace(/([kMGTmunp]?)ohm\b/g, "$1Ω").replace(/(^|[\s(*/])u(?=[A-ZΩa-z])/g, "$1µ").replace(/ \/ /g, "/").replace(/ \* /g, "·"); }
export function fmt(v) {
  const m = M();
  if (v == null || typeof v === "function") return "";
  if (typeof v === "number") return fmtNum(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return v;
  try {
    if (m.isResultSet && m.isResultSet(v)) return fmt(v.entries[v.entries.length - 1]);
    if (v.isNode) return pretty(v.toString({ implicit: "hide", parenthesis: "auto" }));
    if (m.isUnit(v)) { const mode = FMT.mode, p = FMT.digits || 4; return prettyUnit(mode === "sci" ? m.format(v, { notation: "exponential", precision: p }) : mode === "eng" ? m.format(v, { notation: "engineering", precision: p }) : mode === "fixed" ? m.format(v, { notation: "fixed", precision: p }) : mode === "sig" ? m.format(v, { precision: p }) : m.format(v, { precision: 5 })); }
    if (m.isComplex(v)) return m.format(v, { precision: 8 }).replace(/-/g, "−");
    if (m.isFraction(v)) return m.format(v, { fraction: "ratio" });
    if (m.isMatrix(v) || Array.isArray(v)) return m.format(v, { precision: 6 });
    if (m.isBigNumber(v)) return m.format(v, { precision: 12 });
  } catch (_) {}
  return String(v);
}

// ---------- extra functions you can use in blocks ----------
let installed = false;
function install() {
  if (installed || !ready()) return; installed = true;
  const m = M();
  const fnOf = (node, v, scope) => { const c = node.compile(); return x => { const sc = new Map(scope); sc.set(v, x); const r = c.evaluate(sc); return typeof r === "number" ? r : Number(r); }; };
  const varName = n => (n.isSymbolNode ? n.name : String(n.evaluate()));
  function integral(args, _math, scope) {
    // integral(expr, x, a, b) or integral(expr, a, b) with x
    const [e, a2, a3, a4] = args; let v = "x", A, B;
    if (args.length >= 4) { v = varName(a2); A = a3.evaluate(scope); B = a4.evaluate(scope); } else { A = a2.evaluate(scope); B = a3.evaluate(scope); }
    const f = fnOf(e, v, scope), n = 2000, h = (B - A) / n; let s = f(A) + f(B);
    for (let i = 1; i < n; i++) s += f(A + i * h) * (i % 2 ? 4 : 2);
    return s * h / 3;
  }
  integral.rawArgs = true;
  function limit(args, _math, scope) {
    const [e, vn, an] = args, v = varName(vn), a = an.evaluate(scope), f = fnOf(e, v, scope);
    const side = s => { let last = NaN; for (let k = 2; k <= 9; k++) { const y = f(a + s * Math.pow(10, -k)); if (isFinite(y)) last = y; } return last; };
    if (!isFinite(a)) { const y1 = f(a > 0 ? 1e8 : -1e8), y2 = f(a > 0 ? 1e10 : -1e10); return Math.abs(y1 - y2) < 1e-6 * (1 + Math.abs(y2)) ? y2 : (Math.abs(y2) > Math.abs(y1) ? Math.sign(y2) * Infinity : y2); }
    const l = side(-1), r = side(1);
    if (Math.abs(l - r) <= 1e-5 * (1 + Math.abs(l))) return Math.round((l + r) / 2 * 1e9) / 1e9;
    if (Math.abs(l) > 1e6 && Math.abs(r) > 1e6 && Math.sign(l) === Math.sign(r)) return Math.sign(l) * Infinity;
    throw new Error("The limit doesn't exist (left and right differ)");
  }
  limit.rawArgs = true;
  function nsum(args, _math, scope) {
    const [e, vn, an, bn] = args, v = varName(vn), f = fnOf(e, v, scope);
    const a = an.evaluate(scope), b = bn.evaluate(scope); let s = 0;
    if (b - a > 1e6) throw new Error("That sum is too long");
    for (let k = a; k <= b; k++) s += f(k);
    return s;
  }
  nsum.rawArgs = true;
  const par = (...xs) => { let s2 = null; for (const x of xs) { const inv = m.divide(1, x); s2 = s2 === null ? inv : m.add(s2, inv); } return m.divide(1, s2); };
  const COLORS = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"];
  function colorcode(...bands) {
    const list = bands.flatMap(b => String(b).toLowerCase().split(/[\s,"']+/)).filter(Boolean).map(b => b === "gray" ? "grey" : b === "purple" ? "violet" : b);
    const sig = list.filter(b => COLORS.includes(b));
    if (sig.length < 3) throw new Error("Give at least 3 colour bands, e.g. colorcode(\"brown black red\")");
    const digits = sig.length >= 4 && list.length >= 5 ? sig.slice(0, 3) : sig.slice(0, 2), mult = sig[digits.length];
    const val = Number(digits.map(d => COLORS.indexOf(d)).join("")) * Math.pow(10, COLORS.indexOf(mult));
    return m.unit(val, "ohm");
  }
  m.import({ integral, limit, series: nsum, log10: x => Math.log10(x), ln: x => Math.log(x), cbrt: x => Math.cbrt(x), par, colorcode,
    eps0: m.electricConstant, mu0: m.magneticConstant, qe: m.elementaryCharge, kB: m.boltzmann, c0: m.speedOfLight, hP: m.planckConstant, NA: m.avogadro }, { override: true });
}

// ---------- solving ----------
function compileF(expr, v, scope) {
  const c = M().parse(expr).compile();
  return x => { const sc = new Map(scope); sc.set(v, x); try { const r = c.evaluate(sc); return typeof r === "number" ? r : (r && typeof r.re === "number" && Math.abs(r.im) < 1e-12 ? r.re : NaN); } catch (_) { return NaN; } };
}
export function realRoots(f) {
  const roots = [];
  const add = r => { if (!isFinite(r)) return; if (Math.abs(f(r)) > 1e-6 * (1 + Math.abs(r))) return; if (!roots.some(q => Math.abs(q - r) < 1e-7 * (1 + Math.abs(r)))) roots.push(r); };
  const bisect = (a, b, fa) => { for (let i = 0; i < 100; i++) { const m = (a + b) / 2, fm = f(m); if (!isFinite(fm)) return NaN; if (fm === 0) return m; if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; };
  for (const [lo, hi, n] of [[-12, 12, 4800], [-120, 120, 4800], [-1e4, 1e4, 6000]]) {
    let px = lo, py = f(lo);
    for (let i = 1; i <= n; i++) {
      const x = lo + (hi - lo) * i / n, y = f(x);
      if (isFinite(py) && isFinite(y)) {
        if (y === 0) add(x);
        else if ((py < 0) !== (y < 0)) add(bisect(px, x, py));
        else if (i > 1) {
          // touching zero --> double roots like (x−1)²
          const xm = (px + x) / 2, ym = f(xm);
          if (Math.abs(ym) < Math.abs(py) && Math.abs(ym) < Math.abs(y) && Math.abs(ym) < 1e-3) {
            let a = px, b = x; for (let k = 0; k < 80; k++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (Math.abs(f(m1)) < Math.abs(f(m2))) b = m2; else a = m1; }
            add((a + b) / 2);
          }
        }
      }
      px = x; py = y;
    }
    if (roots.length) break;
  }
  return roots.sort((a, b) => a - b).slice(0, 12).map(r => { const k = Math.round(r); return Math.abs(r - k) < 1e-9 ? k : Math.round(r * 1e10) / 1e10; });
}
function solveSystem(eqs, vars, scope) {
  const fs = eqs.map(e => { const c = M().parse(`(${e.lhs}) - (${e.rhs})`).compile(); return vals => { const sc = new Map(scope); vars.forEach((v, i) => sc.set(v, vals[i])); const r = c.evaluate(sc); return typeof r === "number" ? r : NaN; }; });
  const n = vars.length, z = new Array(n).fill(0);
  const A = fs.map(f => vars.map((_, j) => { const e = z.slice(); e[j] = 1; return f(e) - f(z); })), b = fs.map(f => -f(z));
  // check that the system really is linear
  for (let t = 0; t < 3; t++) {
    const r = vars.map(() => Math.random() * 4 - 2);
    for (let i = 0; i < fs.length; i++) { const lin = A[i].reduce((s, a, j) => s + a * r[j], 0) - b[i]; if (Math.abs(lin - fs[i](r)) > 1e-7 * (1 + Math.abs(lin))) return null; }
  }
  try { const x = M().lusolve(A, b); return vars.map((v, i) => [v, Number(x[i][0])]); } catch (_) { return null; }
}

// ---------- equivalence checks for derivations ----------
function samples(vars, k = 7) { const out = []; for (let i = 0; i < k; i++) { const m = new Map(); for (const v of vars) m.set(v, 0.37 + Math.random() * 2.5); out.push(m); } return out; }
function evalAt(c, scope, pt) { const sc = new Map(scope); for (const [k, v] of pt) sc.set(k, v); try { const r = c.evaluate(sc); return typeof r === "number" ? r : NaN; } catch (_) { return NaN; } }
function sameExpr(a, b, scope) {
  const vars = new Set([...freeSymbols(a, scope), ...freeSymbols(b, scope)]);
  const ca = M().parse(a).compile(), cb = M().parse(b).compile(); let good = 0;
  for (const p of samples(vars)) {
    const x = evalAt(ca, scope, p), y = evalAt(cb, scope, p);
    if (!isFinite(x) || !isFinite(y)) continue;
    if (Math.abs(x - y) > 1e-7 * (1 + Math.abs(x))) return false;
    good++;
  }
  return good >= 3 ? true : null;
}
function sameEquation(e1, e2, scope) {
  const vars = new Set([...freeSymbols(e1.lhs, scope), ...freeSymbols(e1.rhs, scope), ...freeSymbols(e2.lhs, scope), ...freeSymbols(e2.rhs, scope)]);
  if (vars.size === 1) {
    const v = [...vars][0];
    const r1 = realRoots(compileF(`(${e1.lhs})-(${e1.rhs})`, v, scope)), r2 = realRoots(compileF(`(${e2.lhs})-(${e2.rhs})`, v, scope));
    return r1.length === r2.length && r1.every((r, i) => Math.abs(r - r2[i]) < 1e-6 * (1 + Math.abs(r)));
  }
  // same solution set if the two "lhs − rhs" only differ by a constant factor
  const c1 = M().parse(`(${e1.lhs})-(${e1.rhs})`).compile(), c2 = M().parse(`(${e2.lhs})-(${e2.rhs})`).compile();
  let ratio = null, good = 0;
  for (const p of samples(vars, 9)) {
    const a = evalAt(c1, scope, p), b = evalAt(c2, scope, p);
    if (!isFinite(a) || !isFinite(b) || Math.abs(b) < 1e-12) continue;
    const r = a / b; if (ratio === null) ratio = r; else if (Math.abs(r - ratio) > 1e-7 * (1 + Math.abs(ratio))) return false;
    good++;
  }
  return good >= 3 && ratio !== 0 ? true : null;
}
// a ✗ on multi variable lines is too often just a separate equation (a system), so stay quiet instead
function stepVerdict(prev, a, scope) {
  const vars = new Set([...freeSymbols(prev.lhs, scope), ...freeSymbols(prev.rhs, scope), ...freeSymbols(a.lhs, scope), ...freeSymbols(a.rhs, scope)]);
  const ok = sameEquation(prev, a, scope);
  if (vars.size > 1 && ok === false) return null;
  return ok;
}

// ---------- "why is this step wrong?" hints (offline) ----------
const nice = x => fmtNum(Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x).replace(/ ≈.*$/, "");
function topTerms(expr) { // split a sum into its signed terms
  const out = []; let depth = 0, cur = "", sign = "+";
  const s = expr.trim();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth--;
    if (depth === 0 && (c === "+" || c === "-") && i > 0 && !/[*/^(eE]$/.test(s.slice(0, i).trim().slice(-1))) { if (cur.trim()) out.push([sign, cur.trim()]); sign = c; cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) out.push([sign, cur.trim()]);
  return out;
}
function exprHint(a, b, scope) {
  const vars = new Set([...freeSymbols(a, scope), ...freeSymbols(b, scope)]);
  const ca = M().parse(a).compile(), cb = M().parse(b).compile();
  const pts = samples(vars, 6), va = [], vb = [];
  for (const p of pts) { const x = evalAt(ca, scope, p), y = evalAt(cb, scope, p); if (isFinite(x) && isFinite(y)) { va.push(x); vb.push(y); } }
  if (va.length < 3) return "";
  const same = arr => arr.every(v => Math.abs(v - arr[0]) < 1e-7 * (1 + Math.abs(arr[0])));
  const diff = vb.map((y, i) => y - va[i]), ratio = vb.map((y, i) => Math.abs(va[i]) > 1e-12 ? y / va[i] : NaN);
  if (same(ratio) && Math.abs(ratio[0] + 1) < 1e-7) return "The sign of the whole expression flipped.";
  // one term with the wrong sign --> b = a − 2·term
  for (const [sg, t] of topTerms(a)) {
    try {
      const ct = M().parse(t).compile(); let ok = true;
      pts.forEach((p, i) => { if (i >= va.length) return; const tv = evalAt(ct, scope, p) * (sg === "-" ? -1 : 1); if (!(Math.abs(vb[i] - (va[i] - 2 * tv)) < 1e-7 * (1 + Math.abs(va[i])))) ok = false; });
      if (ok) return `Sign slip: the term ${pretty((sg === "-" ? "−" : "") + t)} changed sign.`;
    } catch (_) {}
  }
  if (same(diff)) return `Off by a constant: this line is ${diff[0] > 0 ? "larger" : "smaller"} by ${nice(Math.abs(diff[0]))} everywhere. Check the constant terms.`;
  if (same(ratio) && isFinite(ratio[0])) return `Off by a factor of ${nice(ratio[0])}. Check what you multiplied or divided by.`;
  const v = [...vars][0];
  if (v && vars.size === 1) { const p = new Map([[v, 2]]); const x = evalAt(ca, scope, p), y = evalAt(cb, scope, p); if (isFinite(x) && isFinite(y)) return `Not equal: at ${v} = 2 the line above is ${nice(x)} but this line is ${nice(y)}.`; }
  return "These two lines don't give the same values.";
}
function eqHint(prev, cur, scope) {
  const vars = [...new Set([...freeSymbols(prev.lhs, scope), ...freeSymbols(prev.rhs, scope), ...freeSymbols(cur.lhs, scope), ...freeSymbols(cur.rhs, scope)])];
  if (vars.length !== 1) return "";
  const v = vars[0];
  const r1 = realRoots(compileF(`(${prev.lhs})-(${prev.rhs})`, v, scope)), r2 = realRoots(compileF(`(${cur.lhs})-(${cur.rhs})`, v, scope));
  const list = rs => rs.length ? rs.map(r => `${v} = ${nice(r)}`).join(", ") : "no real solution";
  if (!r1.length) return "The line above has no real solution, so this step can't match it.";
  // a term moved across the = without changing its sign
  const same = (x, y) => x.length === y.length && x.length && x.every((r, i) => Math.abs(r - y[i]) < 1e-7 * (1 + Math.abs(r)));
  for (const [side, other, flip] of [[prev.lhs, prev.rhs, false], [prev.rhs, prev.lhs, true]]) {
    for (const [sg, t] of topTerms(side)) {
      const st = (sg === "-" ? "-" : "+") + "(" + t + ")";
      const L = flip ? `(${other}) - ${st}` : `(${side}) - ${st}`, R = flip ? `(${side}) + ${st}` : `(${other}) + ${st}`;
      try {
        const wrong = realRoots(compileF(`(${flip ? R : L})-(${flip ? L : R})`, v, scope));
        if (same(wrong, r2)) return `Sign slip: when ${pretty((sg === "-" ? "−" : "") + t)} moves to the other side of the =, its sign should flip. The line above gives ${list(r1)}.`;
      } catch (_) {}
    }
  }
  if (r1.length === r2.length && r2.length) {
    if (r2.every((r, i) => Math.abs(r + r1[r1.length - 1 - i]) < 1e-7 * (1 + Math.abs(r)))) return `Sign slip: this line gives ${list(r2)} but the line above gives ${list(r1)}. Check the sign when a term moves across the =.`;
    const k = r1.map((r, i) => Math.abs(r) > 1e-12 ? r2[i] / r : NaN);
    if (k.every(x => isFinite(x) && Math.abs(x - k[0]) < 1e-7 * (1 + Math.abs(k[0]))) && Math.abs(k[0] - 1) > 1e-9) return `Off by a factor of ${nice(k[0])}: this line gives ${list(r2)}, the line above gives ${list(r1)}. Did you multiply or divide only one side?`;
  }
  if (r2.length < r1.length) return `You lost a solution: the line above gives ${list(r1)}, this line only ${list(r2)}. Dividing by something containing ${v}, or taking a square root without ±, drops solutions.`;
  if (r2.length > r1.length) return `This line gains a solution: ${list(r2)} instead of ${list(r1)}. Squaring both sides can add extra answers.`;
  return `The line above gives ${list(r1)}, this line gives ${list(r2)}.`;
}

// ---------- evaluating a block ----------
// Each line --> { kind, show, cls } where cls is "val" | "ok" | "bad" | "err" | "note" | ""
export function analyze(line) {
  const s = normalize(line);
  if (!s) return { kind: "empty", s };
  let m;
  if (/^=/.test(s)) return { kind: "cont", s, expr: s.slice(1).trim() };
  if ((m = /^d\/d([a-zA-Z])\s*(.+)$/.exec(s))) return { kind: "deriv", s, v: m[1], expr: m[2].trim() };
  if ((m = /^solve\s*(?:for\s+([a-zA-Z]\w*)\s*[:,]?)?\s*(.+)$/i.exec(s))) return { kind: "solve", s, v: m[1] || null, body: m[2] };
  if ((m = /^(simplify|expand|factor)\s*(.+)$/i.exec(s)) && !/^\(/.test(m[2])) return { kind: m[1].toLowerCase(), s, expr: m[2] };
  if ((m = /^(?:lim|limit)\s*_?\s*\(?\s*([a-zA-Z])\s*(?:->|→|to)\s*([^)\s]+)\s*\)?\s+(.+)$/.exec(s))) return { kind: "limit", s, v: m[1], at: m[2], expr: m[3] };
  // engineering lines --> truth tables, base conversion, matrices, two's complement, bitwise
  if ((m = /^(truth|kmap|logic)\s+(.+)$/i.exec(s))) return { kind: "logic", s, expr: m[2] };
  if ((m = /^(.+?)\s+(?:to|in)\s+(bin|binary|hex|hexadecimal|oct|octal|dec|decimal)$/i.exec(s))) return { kind: "base", s, expr: m[1], to: m[2].toLowerCase() };
  const top = topCall(s);
  if (top) {
    const nm = top.name.toLowerCase(), numArg = x => /^\s*-?(0[bxo][0-9a-f]+|\d+)\s*$/i.test(x);
    if (["rref", "inv", "inverse", "det", "eig", "eigen", "eigs", "eigenvalues"].includes(nm) && top.args.length === 1) return { kind: "matop", s, op: nm, arg: top.args[0] };
    if (["bin", "hex", "oct", "dec"].includes(nm) && top.args.length === 1) return { kind: "base", s, expr: top.args[0], to: nm };
    if (nm === "twos" && top.args.length >= 1) return { kind: "twos", s, arg: top.args[0], bits: top.args[1] };
    if (["and", "or", "xor", "nand", "nor", "xnor", "not", "shl", "shr"].includes(nm) && top.args.every(numArg)) return { kind: "bits", s, op: nm, args: top.args };
  }
  if (top && top.name === "integral" && top.args.length >= 2) {
    const [f, a2, a3, a4] = top.args;
    if (top.args.length === 2) return { kind: "integral", s, expr: f, v: a2.trim() };
    if (top.args.length === 3) return { kind: "integral", s, expr: f, v: "x", a: a2, b: a3 };
    return { kind: "integral", s, expr: f, v: a2.trim(), a: a3, b: a4 };
  }
  if (top && top.name === "limit" && top.args.length === 3) return { kind: "limit", s, expr: top.args[0], v: top.args[1].trim(), at: top.args[2] };
  if (top && top.name === "derivative" && top.args.length === 2) return { kind: "deriv", s, expr: top.args[0], v: top.args[1].trim() };
  const rel = splitRelation(s);
  if (!rel) return { kind: "expr", s, expr: s };
  if (rel.op === "=") {
    const L = rel.lhs.trim();
    if (/^[a-zA-Z]\w*$/.test(L)) return { kind: "assign", s, name: L, lhs: L, rhs: rel.rhs, op: "=" };
    if ((m = /^([a-zA-Z]\w*)\s*\(\s*([a-zA-Z]\w*(?:\s*,\s*[a-zA-Z]\w*)*)\s*\)$/.exec(L)) && !(m[1] in (M() || {}))) return { kind: "func", s, name: m[1], params: m[2].split(",").map(x => x.trim()), lhs: L, rhs: rel.rhs, op: "=" };
    return { kind: "eq", s, lhs: rel.lhs, rhs: rel.rhs, op: "=" };
  }
  return { kind: "ineq", s, lhs: rel.lhs, rhs: rel.rhs, op: rel.op };
}
// "name(a, b, c)" covering the whole line --> { name, args }
function topCall(s) {
  const m = /^([a-zA-Z]\w*)\s*\(/.exec(s); if (!m) return null;
  let depth = 0;
  for (let i = m[0].length - 1; i < s.length; i++) { const c = s[i]; if ("([{".includes(c)) depth++; else if (")]}".includes(c)) { depth--; if (!depth) { if (s.slice(i + 1).trim()) return null; return { name: m[1], args: topLevelSplit(s.slice(m[0].length, i), [","]) }; } } }
  return null;
}
// user functions defined so far (f(x) = …), per evaluation --> the algebra engine inlines them
const DEFS = new WeakMap();
const defsOf = scope => { let d = DEFS.get(scope); if (!d) DEFS.set(scope, d = new Map()); return d; };
const symShow = sx => pretty(CAS.str(sx)).replace(/\blog\(/g, "ln(").replace(/\blog10\(/g, "log(").replace(/(\d)·(?=[a-zA-Zπ√(])/g, "$1").replace(/([a-zA-Z²³)])·(?=[a-zA-Z√])/g, "$1 ").replace(/√\((\w+)\)/g, "√$1").replace(/ - /g, " − ");
const showSols = (v, sols) => sols.length ? sols.map(x => `${v} = ${FMT.mode === "auto" || FMT.mode === "exact" ? symShow(CAS.simplifyStr(x)) : fmtNum(numOf(x))}`).join(", ") : "no real solution";
const numOf = x => { try { const r = M().evaluate(String(x)); return typeof r === "number" ? r : NaN; } catch (_) { return NaN; } };
const roundv = x => typeof x === "number" ? (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x) : x;
function solveLine(eq, v, scope) {
  const vars0 = [...new Set([...freeSymbols(eq.lhs, scope), ...freeSymbols(eq.rhs, scope)])];
  const t0 = v || (vars0.length === 1 ? vars0[0] : null);
  if (t0) {
    try {
      const r = CAS.solveSteps(eq.lhs, eq.rhs, t0, defsOf(scope), scope);
      if (r.ok) return { show: r.sols.length ? showSols(t0, r.sols) : (r.always ? "true for every " + t0 : "no real solution"), tex: r.sols.length && (FMT.mode === "auto" || FMT.mode === "exact") ? r.sols.map(x => `${t0}=${CAS.tex(CAS.simplifyStr(x))}`).join(",\\ ") : null, cls: r.sols.length ? "val" : "note", steps: r.steps, v: t0, roots: r.sols.map(numOf), sym: r.sols.length === 1 ? `${t0}_1 = ${CAS.str(CAS.simplifyStr(r.sols[0]))}` : null };
    } catch (_) {}
  }
  const vars = [...new Set([...freeSymbols(eq.lhs, scope), ...freeSymbols(eq.rhs, scope)])];
  const target = v || (vars.length === 1 ? vars[0] : vars.includes("x") ? "x" : null);
  if (!target) return { show: vars.length ? "two or more unknowns: try Graph" : "", cls: "note" };
  const roots = realRoots(compileF(`(${eq.lhs})-(${eq.rhs})`, target, scope));
  if (!roots.length) return { show: "no real solution", cls: "note" };
  return { show: roots.map(r => `${target} = ${fmtNum(r)}`).join(", "), cls: "val", roots, v: target };
}
export function evalBlock(lines, scope, opts = {}) {
  install();
  const m = M(), out = [], defs = defsOf(scope);
  const baseFmt = Object.assign({ mode: "auto", digits: 4 }, opts.fmt || {});
  let prev = null; // previous meaningful line, used for the step checks
  const eqLines = [];
  for (let i = 0; i < lines.length; i++) {
    const a = analyze(lines[i]); let r = { show: "", cls: "" };
    FMT = Object.assign({}, baseFmt, (opts.rowFmt && opts.rowFmt[i]) || {});
    try {
      switch (a.kind) {
        case "empty": prev = null; break;
        case "assign": {
          const free = freeSymbols(a.rhs, scope);
          free.delete(a.name);
          const stepOfPrev = prev && (prev.kind === "eq" || prev.kind === "assign-eq") && freeSymbols(`${prev.lhs}-(${prev.rhs})`, scope).has(a.name);
          if (stepOfPrev || free.size) {
            // "x = 4" under "2x + 3 = 11" is a step, but "y = 2x + 1" is a relation to graph
            a.kind = "eq";
            if (prev && opts.check !== false && (prev.kind === "eq")) { const ok = stepVerdict(prev, a, scope); r = ok === null ? { show: "", cls: "" } : { show: ok ? "✓" : "✗ doesn't follow from the line above", cls: ok ? "ok" : "bad", hint: ok ? "" : eqHint(prev, a, scope) }; }
            else r = free.size ? { show: "graphable", cls: "note" } : r;
            eqLines.push(a); prev = a; break;
          }
          const v = m.evaluate(`${a.name} = ${a.rhs}`, scope);
          r = { show: fmt(v), cls: "val" }; prev = null; break;
        }
        case "func": {
          // F(x) = ∫ f dx  or  g(x) = d/dx f --> define the function as the worked out result
          const inner = analyze(a.rhs); let rhs = a.rhs, r0 = null;
          if (inner.kind === "integral" && inner.a == null) { const I = CAS.integrate(inner.expr, inner.v, null, null, defs, scope); if (I.ok) { rhs = I.result; r0 = { show: `${a.lhs} = ${symShow(I.result)} (+C)`, cls: "val", steps: I.steps }; } else r0 = { show: "no antiderivative found", cls: "note", steps: I.steps }; }
          else if (inner.kind === "deriv") { const D = CAS.differentiate(inner.expr, inner.v, defs); rhs = D.result; r0 = { show: `${a.lhs} = ${symShow(D.result)}`, cls: "val", steps: D.steps }; }
          m.evaluate(`${a.lhs} = ${rhs}`, scope); defs.set(a.name, { params: a.params, body: rhs });
          r = r0 || { show: "defined", cls: "note" }; prev = null; break;
        }
        case "deriv": {
          const D = CAS.differentiate(a.expr, a.v, defs);
          r = { show: `= ${symShow(D.result)}`, tex: "=" + D.tex, cls: "val", steps: D.steps, sym: `D(${a.v}) = ${D.result}` }; prev = null; break;
        }
        case "integral": {
          if (a.a == null) {
            const I = CAS.integrate(a.expr, a.v, null, null, defs, scope);
            r = I.ok ? { show: `= ${symShow(I.result)} + C`, tex: "=" + I.tex + "+C", cls: "val", steps: I.steps, sym: `F(${a.v}) = ${I.result}` } : { show: "no antiderivative found", cls: "note", steps: I.steps };
          } else {
            const I = CAS.integrate(a.expr, a.v, a.a, a.b, defs, scope);
            r = I.ok ? { show: `${I.numeric ? "≈" : "="} ${fmtNum(I.value)}`, cls: "val", steps: I.steps, value: I.value } : { show: "diverges / undefined", cls: "note", steps: I.steps };
          }
          prev = null; break;
        }
        case "limit": {
          const L = CAS.limitSteps(a.expr, a.v, a.at === "Infinity" || a.at === "inf" ? Infinity : a.at === "-Infinity" ? -Infinity : a.at, defs, scope);
          r = L.ok ? { show: `= ${fmtNum(L.value)}`, cls: "val", steps: L.steps, value: L.value } : { show: "the limit doesn't exist", cls: "note", steps: L.steps };
          prev = null; break;
        }
        case "matop": {
          const v = m.evaluate(a.arg, scope), op = a.op;
          const R = op === "rref" ? ENG.rref(v) : op === "det" ? ENG.det(v) : op === "inv" || op === "inverse" ? ENG.inverse(v) : ENG.eigen(v);
          r = { show: op === "det" ? `= ${fmtNum(R.value)}` : op.startsWith("eig") ? R.show : (R.ok ? "= " : "") + R.show, cls: R.ok ? "val" : "note", steps: R.steps, mat: R.value && Array.isArray(R.value) ? R.value : null };
          prev = null; break;
        }
        case "base": { const R = ENG.convertBase(a.expr, a.to, scope); r = { show: R.show, cls: "val", steps: R.steps }; prev = null; break; }
        case "twos": { const R = ENG.twos(a.arg, a.bits, scope); r = { show: R.show, cls: "val", steps: R.steps }; prev = null; break; }
        case "bits": { const R = ENG.bitwise(a.op, a.args, scope); r = { show: R.show, cls: "val", steps: R.steps }; prev = null; break; }
        case "logic": { const R = ENG.truthTable(a.expr); r = { show: R.show, tex: R.tex, cls: "val", steps: R.steps }; prev = null; break; }
        case "simplify": case "expand": case "factor": {
          const R = CAS.rewriteSteps(a.kind, a.expr, null, defs);
          r = { show: `= ${symShow(R.result)}`, tex: "=" + R.tex, cls: "val", steps: R.steps, sym: R.result }; prev = null; break;
        }
        case "solve": {
          const parts = topLevelSplit(a.body, [","]).map(p => splitRelation(p.trim())).filter(Boolean);
          if (parts.length >= 2) {
            const vars = [...new Set(parts.flatMap(p => [...freeSymbols(p.lhs, scope), ...freeSymbols(p.rhs, scope)]))].sort();
            const st = vars.length === parts.length && CAS.solveSystemSteps(parts, vars, scope);
            const sol = st ? st.sols : vars.length === parts.length && solveSystem(parts, vars, scope);
            r = sol ? { show: sol.map(([v, x]) => `${v} = ${fmtNum(roundv(x))}`).join(", "), cls: "val", steps: st ? st.steps : null } : { show: "couldn't solve this system", cls: "note" };
          } else if (parts.length === 1) r = solveLine(parts[0], a.v, scope);
          else r = solveLine({ lhs: a.body, rhs: "0" }, a.v, scope);
          prev = null; break;
        }
        case "eq": {
          const free = new Set([...freeSymbols(a.lhs, scope), ...freeSymbols(a.rhs, scope)]);
          if (!free.size) { const L = m.evaluate(a.lhs, scope), R = m.evaluate(a.rhs, scope); const ok = m.equal ? m.deepEqual(m.round(L, 9), m.round(R, 9)) : L === R; r = { show: ok ? "✓" : "✗ not equal", cls: ok ? "ok" : "bad" }; }
          else if (prev && prev.kind === "eq" && opts.check !== false) {
            const ok = stepVerdict(prev, a, scope);
            r = ok === null ? solveLine(a, null, scope) : { show: ok ? "✓" : "✗ doesn't follow from the line above", cls: ok ? "ok" : "bad", hint: ok ? "" : eqHint(prev, a, scope) };
          } else if (free.size === 1) r = solveLine(a, null, scope);
          else r = { show: "graphable", cls: "note" };
          eqLines.push(a); prev = a; break;
        }
        case "ineq": {
          const free = new Set([...freeSymbols(a.lhs, scope), ...freeSymbols(a.rhs, scope)]);
          if (!free.size) { const v = m.evaluate(a.s.replace(/(^|[^<>!=])=([^=]|$)/, "$1==$2"), scope); r = { show: v ? "✓ true" : "✗ false", cls: v ? "ok" : "bad" }; }
          else r = { show: "graphable", cls: "note" };
          prev = null; break;
        }
        case "cont": {
          const base = prev ? (prev.kind === "eq" ? prev.rhs : prev.expr) : null;
          if (base != null && opts.check !== false) { const ok = sameExpr(base, a.expr, scope); r = ok === null ? { show: "", cls: "" } : { show: ok ? "✓" : "✗ not equal to the line above", cls: ok ? "ok" : "bad", hint: ok ? "" : exprHint(base, a.expr, scope) }; }
          else { const v = m.evaluate(a.expr, scope); r = { show: fmt(v), cls: "val" }; }
          prev = { kind: "expr", expr: a.expr }; break;
        }
        case "expr": {
          const free = freeSymbols(a.expr, scope);
          if (free.size) {
            if (prev && prev.kind === "expr" && opts.check !== false) { const ok = sameExpr(prev.expr, a.expr, scope); r = ok === null ? { show: "", cls: "" } : { show: ok ? "✓" : "✗ not equal to the line above", cls: ok ? "ok" : "bad", hint: ok ? "" : exprHint(prev.expr, a.expr, scope) }; }
            else if (free.size === 1 && free.has("x")) r = { show: "graphable", cls: "note" };
            prev = a; break;
          }
          const v = m.evaluate(a.expr, scope);
          r = typeof v === "function" ? { show: "", cls: "" } : { show: `= ${fmt(v)}`, cls: "val" };
          prev = null; break;
        }
      }
    } catch (e) {
      r = { show: "?", cls: "err", err: String(e && e.message || e).slice(0, 120) };
      prev = null;
    }
    // block of equations with as many unknowns as lines --> solve the system on the last line
    out.push(r);
  }
  if (eqLines.length >= 2 && !opts.noSystem) {
    const vars = [...new Set(eqLines.flatMap(e => [...freeSymbols(e.lhs, scope), ...freeSymbols(e.rhs, scope)]))].sort();
    const allSteps = out.every(o => o.cls !== "ok" && o.cls !== "bad");
    if (allSteps && vars.length === eqLines.length) {
      const st = CAS.solveSystemSteps(eqLines, vars, scope), sol = st ? st.sols : solveSystem(eqLines, vars, scope);
      if (sol) { const last = lines.map((l, i) => [l, i]).filter(([l]) => l.trim()).pop()[1]; FMT = baseFmt; out[last] = { show: sol.map(([v, x]) => `${v} = ${fmtNum(roundv(x))}`).join(", "), cls: "val", steps: st ? st.steps : null }; }
    }
  }
  return out;
}
// Evaluate many blocks in reading order with one shared scope --> returns Map(id → results)
export function evalAll(blocks) {
  if (!ready()) return new Map();
  install();
  const scope = new Map(), res = new Map();
  for (const b of blocks) res.set(b.id, evalBlock(b.lines, scope, { check: b.check !== false, fmt: b.fmt, rowFmt: b.rowFmt }));
  FMT = { mode: "auto", digits: 4 };
  return { res, scope };
}

// ---------- graphs ----------
export const GRAPH_COLORS = ["#2356E4", "#D7343C", "#138654", "#E8890C", "#7146D4", "#0E9AA7", "#1D2232"];
function tuple(s) { const m = /^\((.*)\)$/.exec(s.trim()); if (!m) return null; const p = topLevelSplit(m[1], [","]); return p.length === 2 ? p.map(x => x.trim()) : null; }
function pointList(s) {
  const parts = topLevelSplit(s.trim(), [","]).map(x => x.trim()).filter(Boolean);
  // "(1,2),(3,4)" splits at the top level into "(1,2)" "(3,4)"
  if (!parts.length || !parts.every(p => /^\(.*\)$/.test(p))) return null;
  const pts = parts.map(tuple);
  if (pts.some(p => !p)) return null;
  try { return pts.map(([a, b]) => [Number(M().evaluate(a)), Number(M().evaluate(b))]); } catch (_) { return null; }
}
const RESERVED = ["x", "y", "z", "t", "theta", "r"];
function paramsOf(exprs, scope) { const out = new Set(); for (const e of exprs) for (const s of freeSymbols(e, scope)) if (!RESERVED.includes(s)) out.add(s); return [...out]; }
// returns a description that the plotter uses
export function compileRow(src, scope) {
  install();
  const m = M(), s = normalize(src || "");
  if (!s) return { type: "empty" };
  try {
    let mm;
    if ((mm = /^<(.+)>$/.exec(s))) { const p = topLevelSplit(mm[1], [","]); if (p.length === 2) return { type: "vector", exprs: p, params: paramsOf(p, scope), c: p.map(x => m.parse(x).compile()) }; }
    const pts = pointList(s);
    if (pts) return { type: "points", pts, params: [] };
    const t3 = /^\((.*)\)$/.exec(s.trim()) && topLevelSplit(s.trim().slice(1, -1), [","]);
    if (t3 && t3.length === 3) return { type: "curve3", exprs: t3, params: paramsOf(t3, scope), c: t3.map(x => m.parse(x.trim()).compile()) };
    const tp = tuple(s);
    if (tp) return { type: "param", exprs: tp, params: paramsOf(tp, scope), c: tp.map(x => m.parse(x).compile()) };
    const rel = splitRelation(s);
    if (!rel) {
      const f = m.parse(s);
      if (freeSymbols(s, scope).has("y")) return { type: "surface", params: paramsOf([s], scope), c: f.compile() };
      return { type: "fx", params: paramsOf([s], scope), c: f.compile() };
    }
    const L = rel.lhs.trim(), R = rel.rhs.trim();
    if (rel.op === "=") {
      const fl = freeSymbols(R, scope);
      if (L === "y" && !fl.has("y")) return { type: "fx", params: paramsOf([R], scope), c: m.parse(R).compile() };
      if (L === "x" && !fl.has("x")) return { type: "xy", params: paramsOf([R], scope), c: m.parse(R).compile() };
      if (L === "r" && !fl.has("r")) return { type: "polar", params: paramsOf([R], scope), c: m.parse(R).compile() };
      if (L === "z" && !fl.has("z")) return { type: "surface", params: paramsOf([R], scope), c: m.parse(R).compile() };
      if (/^[a-zA-Z]\w*\(x\)$/.test(L)) return { type: "fx", params: paramsOf([R], scope).filter(p => p !== L.split("(")[0]), c: m.parse(R).compile() };
      return { type: "implicit", params: paramsOf([L, R], scope), c: m.parse(`(${L}) - (${R})`).compile() };
    }
    return { type: "ineq", op: rel.op, params: paramsOf([L, R], scope), c: m.parse(`(${L}) - (${R})`).compile() };
  } catch (e) { return { type: "error", err: String(e.message || e) }; }
}
// least squares curve fits for point lists
export function fitPoints(pts, kind) {
  const n = pts.length; if (n < 2) return null;
  const lin = (X, Y) => { let sx = 0, sy = 0, sxx = 0, sxy = 0; for (let i = 0; i < X.length; i++) { sx += X[i]; sy += Y[i]; sxx += X[i] * X[i]; sxy += X[i] * Y[i]; } const d = X.length * sxx - sx * sx; if (Math.abs(d) < 1e-12) return null; const a = (X.length * sxy - sx * sy) / d; return [a, (sy - a * sx) / X.length]; };
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), r = v => +v.toPrecision(4);
  let f, eq;
  if (kind === "linear") { const c = lin(xs, ys); if (!c) return null; f = x => c[0] * x + c[1]; eq = `y = ${r(c[0])}x + ${r(c[1])}`; }
  else if (kind === "quadratic") {
    if (n < 3) return null;
    const S = k => xs.reduce((s, x) => s + Math.pow(x, k), 0), T = k => xs.reduce((s, x, i) => s + Math.pow(x, k) * ys[i], 0);
    try { const sol = M().lusolve([[S(4), S(3), S(2)], [S(3), S(2), S(1)], [S(2), S(1), n]], [T(2), T(1), T(0)]).map(v => Number(v[0])); f = x => sol[0] * x * x + sol[1] * x + sol[2]; eq = `y = ${r(sol[0])}x² + ${r(sol[1])}x + ${r(sol[2])}`; } catch (_) { return null; }
  } else if (kind === "exp") { if (ys.some(y => y <= 0)) return null; const c = lin(xs, ys.map(Math.log)); if (!c) return null; const A = Math.exp(c[1]); f = x => A * Math.exp(c[0] * x); eq = `y = ${r(A)}·e^(${r(c[0])}x)`; }
  else if (kind === "power") { if (ys.some(y => y <= 0) || xs.some(x => x <= 0)) return null; const c = lin(xs.map(Math.log), ys.map(Math.log)); if (!c) return null; const A = Math.exp(c[1]); f = x => A * Math.pow(x, c[0]); eq = `y = ${r(A)}·x^${r(c[0])}`; }
  else if (kind === "log") { if (xs.some(x => x <= 0)) return null; const c = lin(xs.map(Math.log), ys); if (!c) return null; f = x => c[0] * Math.log(x) + c[1]; eq = `y = ${r(c[0])}·ln(x) + ${r(c[1])}`; }
  else return null;
  const mean = ys.reduce((a, b) => a + b, 0) / n, ssTot = ys.reduce((s, y) => s + (y - mean) ** 2, 0), ssRes = pts.reduce((s, [x, y]) => s + (y - f(x)) ** 2, 0);
  return { f, eq: eq.replace(/\+ -/g, "− ").replace(/-/g, "−"), r2: ssTot ? 1 - ssRes / ssTot : 1 };
}
function niceStep(range, target) { const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
const fmtTick = v => { const s = +v.toPrecision(6); return String(Math.abs(s) < 1e-12 ? 0 : s).replace("-", "−"); };

// Draw a graph into ctx (already scaled so 1 unit = 1 local px of the item), W,H in local px, k = device px per local px
// ---------- 3D graphs --> surfaces z = f(x, y) and space curves (x(t), y(t), z(t)) ----------
export const is3D = g => g.rows.some(r => !r.hidden && r._c && (r._c.type === "surface" || r._c.type === "curve3"));
export function defaultView3() { return { az: -0.7, el: 0.5, r: 5 }; }
function hexRGB(h) { const n = parseInt((h || "#2356E4").slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function draw3D(ctx, g, sc, ev, W, H, k, theme) {
  const v3 = g.view3 || (g.view3 = defaultView3());
  const R = v3.r, ca = Math.cos(v3.az), sa = Math.sin(v3.az), ce = Math.cos(v3.el), se = Math.sin(v3.el);
  const s = Math.min(W, H) / (R * 3.3), cx = W / 2, cy = H / 2 + H * 0.04;
  // project --> rotate about z by az, then view from elevation el
  const proj = (x, y, z) => { const xr = x * ca - y * sa, yr = x * sa + y * ca; return [cx + xr * s, cy - (yr * se + z * ce) * s, -yr * ce + z * se]; };
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
  // floor grid at z = −R
  ctx.lineWidth = 1 / k; ctx.strokeStyle = theme.grid; ctx.beginPath();
  for (let i = -4; i <= 4; i++) { const t = R * i / 4; let a = proj(t, -R, -R), b = proj(t, R, -R); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); a = proj(-R, t, -R); b = proj(R, t, -R); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  // shared vertical scale so several surfaces line up
  const N = Math.max(22, Math.min(46, Math.round(20 + k * 8)));
  const surfaces = [];
  let zmax = 0;
  for (const row of g.rows) {
    if (row.hidden || !row._c || row._c.type !== "surface") continue;
    for (const p of row._c.params || []) if (!sc.has(p)) sc.set(p, 1);
    const Z = new Float64Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = -R + 2 * R * i / N, y = -R + 2 * R * j / N, z = ev(row._c.c, [["x", x], ["y", y]]);
      Z[j * (N + 1) + i] = z; if (isFinite(z)) zmax = Math.max(zmax, Math.abs(z));
    }
    surfaces.push({ row, Z });
  }
  const zs = zmax > 0 ? Math.min(1, R / zmax) : 1;  // squash tall surfaces so they fit in the box
  const quads = [];
  const L = [-0.35, -0.45, 0.82];
  for (const { row, Z } of surfaces) {
    const [cr, cg, cb] = hexRGB(row.color);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const id = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const P = id.map(([a, b]) => { const z = Z[b * (N + 1) + a]; return [-R + 2 * R * a / N, -R + 2 * R * b / N, z * zs]; });
      if (P.some(p => !isFinite(p[2]) || Math.abs(p[2]) > R * 1.6)) continue;
      const ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2], vx = P[3][0] - P[0][0], vy = P[3][1] - P[0][1], vz = P[3][2] - P[0][2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const shade = 0.42 + 0.58 * Math.abs(nx * L[0] + ny * L[1] + nz * L[2]);
      const hz = ((P[0][2] + P[2][2]) / 2 / R + 1) / 2; // height tint
      const mix = (c) => Math.round(Math.min(255, (c * (0.75 + 0.5 * hz)) * shade));
      const S2 = P.map(p => proj(p[0], p[1], p[2]));
      quads.push({ d: (S2[0][2] + S2[1][2] + S2[2][2] + S2[3][2]) / 4, S2, fill: `rgb(${mix(cr)},${mix(cg)},${mix(cb)})` });
    }
  }
  quads.sort((a, b) => a.d - b.d);
  ctx.lineWidth = 0.6 / k; ctx.strokeStyle = "rgba(0,0,0,.14)"; ctx.lineJoin = "round";
  for (const q of quads) {
    ctx.beginPath(); ctx.moveTo(q.S2[0][0], q.S2[0][1]); for (let m = 1; m < 4; m++) ctx.lineTo(q.S2[m][0], q.S2[m][1]); ctx.closePath();
    ctx.fillStyle = q.fill; ctx.fill(); ctx.stroke();
  }
  // space curves
  for (const row of g.rows) {
    if (row.hidden || !row._c || row._c.type !== "curve3") continue;
    for (const p of row._c.params || []) if (!sc.has(p)) sc.set(p, 1);
    ctx.strokeStyle = row.color; ctx.lineWidth = 2.6 / k; ctx.beginPath(); let pen = false;
    const T = row.tmax || Math.PI * 2, M2 = 600;
    for (let i = 0; i <= M2; i++) {
      const t = T * i / M2, x = ev(row._c.c[0], [["t", t]]), y = ev(row._c.c[1], [["t", t]]), z = ev(row._c.c[2], [["t", t]]);
      if (![x, y, z].every(isFinite)) { pen = false; continue; }
      const p = proj(x, y, z); pen ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); pen = true;
    }
    ctx.stroke();
  }
  // axes with labels
  ctx.lineWidth = 1.3 / k; ctx.strokeStyle = theme.axis; ctx.fillStyle = theme.label;
  ctx.font = `600 12px -apple-system, "SF Pro Text", "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const [ax, label] of [[[R * 1.15, 0, 0], "x"], [[0, R * 1.15, 0], "y"], [[0, 0, R * 1.15], "z"]]) {
    const o = proj(0, 0, 0), e = proj(ax[0], ax[1], ax[2]);
    ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    const l = proj(ax[0] * 1.1, ax[1] * 1.1, ax[2] * 1.1); ctx.fillText(label, l[0], l[1]);
  }
  ctx.textAlign = "left"; ctx.font = `500 11px -apple-system, "SF Pro Text", "Segoe UI", sans-serif`;
  ctx.fillText(`x, y ∈ [−${+R.toPrecision(3)}, ${+R.toPrecision(3)}]${zs < 1 ? `   z × ${+zs.toPrecision(2)}` : ""}`, 10, H - 12);
  ctx.restore();
}

export function drawGraph(ctx, g, scope, W, H, k, theme) {
  if (is3D(g)) {
    const sc = new Map(scope); for (const [p, val] of Object.entries(g.params || {})) sc.set(p, val);
    const ev = (c, vars) => { for (const [nn, x] of vars) sc.set(nn, x); try { const r = c.evaluate(sc); return typeof r === "number" ? r : (r && typeof r.re === "number" && Math.abs(r.im) < 1e-9 ? r.re : NaN); } catch (_) { return NaN; } };
    return draw3D(ctx, g, sc, ev, W, H, k, theme);
  }
  const v = g.view, sx = W / (v.xmax - v.xmin), sy = H / (v.ymax - v.ymin);
  const X = x => (x - v.xmin) * sx, Y = y => H - (y - v.ymin) * sy;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
  // grid
  const stx = niceStep(v.xmax - v.xmin, Math.max(4, W / 70)), sty = niceStep(v.ymax - v.ymin, Math.max(4, H / 70));
  ctx.lineWidth = 1 / k;
  for (const [step, alpha] of [[stx / 5, 0.35], [stx, 1]]) {
    ctx.strokeStyle = alpha < 1 ? theme.gridMinor : theme.grid; ctx.beginPath();
    if ((v.xmax - v.xmin) / step < 400) for (let x = Math.ceil(v.xmin / step) * step; x <= v.xmax; x += step) { ctx.moveTo(X(x), 0); ctx.lineTo(X(x), H); }
    const s2 = alpha < 1 ? sty / 5 : sty;
    if ((v.ymax - v.ymin) / s2 < 400) for (let y = Math.ceil(v.ymin / s2) * s2; y <= v.ymax; y += s2) { ctx.moveTo(0, Y(y)); ctx.lineTo(W, Y(y)); }
    ctx.stroke();
  }
  // axes
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 1.4 / k; ctx.beginPath();
  if (v.xmin <= 0 && v.xmax >= 0) { ctx.moveTo(X(0), 0); ctx.lineTo(X(0), H); }
  if (v.ymin <= 0 && v.ymax >= 0) { ctx.moveTo(0, Y(0)); ctx.lineTo(W, Y(0)); }
  ctx.stroke();
  // tick labels
  ctx.fillStyle = theme.label; ctx.font = `500 11px -apple-system, "SF Pro Text", "Segoe UI", sans-serif`;
  const ax = G(X(0), 4, W - 4), ay = G(Y(0), 12, H - 4);
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  for (let x = Math.ceil(v.xmin / stx) * stx; x <= v.xmax; x += stx) if (Math.abs(x) > stx / 2) ctx.fillText(fmtTick(x), X(x), Math.min(ay + 3, H - 13));
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  for (let y = Math.ceil(v.ymin / sty) * sty; y <= v.ymax; y += sty) if (Math.abs(y) > sty / 2) ctx.fillText(fmtTick(y), Math.max(ax - 4, 26), Y(y));
  // rows
  const params = g.params || {};
  const sc = new Map(scope); for (const [p, val] of Object.entries(params)) sc.set(p, val);
  const ev = (c, vars) => { for (const [n, x] of vars) sc.set(n, x); try { const r = c.evaluate(sc); return typeof r === "number" ? r : (r && typeof r.re === "number" && Math.abs(r.im) < 1e-9 ? r.re : NaN); } catch (_) { return NaN; } };
  ctx.lineJoin = ctx.lineCap = "round";
  for (const row of g.rows) {
    if (row.hidden) continue;
    const d = row._c; if (!d || d.type === "empty" || d.type === "error") continue;
    for (const p of d.params || []) if (!sc.has(p)) sc.set(p, 1);
    const col = row.color; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.4 / k;
    const N = Math.min(3000, Math.max(200, Math.round(W * k)));
    if (d.type === "fx" || d.type === "xy") {
      ctx.beginPath(); let pen = false, last = null;
      const span = d.type === "fx" ? v.ymax - v.ymin : v.xmax - v.xmin;
      for (let i = 0; i <= N; i++) {
        const t = d.type === "fx" ? v.xmin + (v.xmax - v.xmin) * i / N : v.ymin + (v.ymax - v.ymin) * i / N;
        const val = ev(d.c, [[d.type === "fx" ? "x" : "y", t]]);
        if (!isFinite(val) || (last !== null && Math.abs(val - last) > span * 3)) { pen = false; last = isFinite(val) ? val : null; continue; }
        const px = d.type === "fx" ? X(t) : X(val), py = d.type === "fx" ? Y(val) : Y(t);
        const cy = Math.max(-1e5, Math.min(1e5, py)), cx = Math.max(-1e5, Math.min(1e5, px));
        if (pen) ctx.lineTo(cx, cy); else { ctx.moveTo(cx, cy); pen = true; }
        last = val;
      }
      ctx.stroke();
      if (d.type === "fx") { // intercept markers
        const marks = []; let pv = null, pt = null;
        for (let i = 0; i <= 400; i++) { const t = v.xmin + (v.xmax - v.xmin) * i / 400, y = ev(d.c, [["x", t]]); if (pv !== null && isFinite(y) && isFinite(pv) && (pv < 0) !== (y < 0) && Math.abs(y - pv) < (v.ymax - v.ymin)) marks.push([t - y * (t - pt) / (y - pv), 0]); pv = y; pt = t; }
        if (v.xmin < 0 && v.xmax > 0) { const y0 = ev(d.c, [["x", 0]]); if (isFinite(y0)) marks.push([0, y0]); }
        ctx.lineWidth = 1.6 / k;
        for (const [mx, my] of marks.slice(0, 12)) { ctx.beginPath(); ctx.arc(X(mx), Y(my), 3.6 / k * Math.max(1, k / 1.5), 0, Math.PI * 2); ctx.fillStyle = theme.bg; ctx.fill(); ctx.stroke(); }
      }
    } else if (d.type === "polar" || d.type === "param") {
      ctx.beginPath(); const T = row.tmax || Math.PI * 2;
      for (let i = 0; i <= N; i++) {
        const t = T * i / N; let x, y;
        if (d.type === "polar") { const r = ev(d.c, [["theta", t], ["t", t], ["x", t]]); x = r * Math.cos(t); y = r * Math.sin(t); }
        else { x = ev(d.c[0], [["t", t]]); y = ev(d.c[1], [["t", t]]); }
        if (!isFinite(x) || !isFinite(y)) continue;
        i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y));
      }
      ctx.stroke();
    } else if (d.type === "implicit" || d.type === "ineq") {
      const cols = Math.min(220, Math.max(60, Math.round(W * k / 4))), rows = Math.max(20, Math.round(cols * H / W));
      const gx = new Float64Array((cols + 1) * (rows + 1));
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) gx[j * (cols + 1) + i] = ev(d.c, [["x", v.xmin + (v.xmax - v.xmin) * i / cols], ["y", v.ymax - (v.ymax - v.ymin) * j / rows]]);
      const cw = W / cols, ch = H / rows;
      if (d.type === "ineq") {
        const want = d.op === "<" || d.op === "<=" ? (z => z < 0) : d.op === "!=" ? (z => Math.abs(z) > 1e-9) : (z => z > 0);
        ctx.globalAlpha = 0.16;
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const z = gx[j * (cols + 1) + i]; if (isFinite(z) && want(z)) ctx.fillRect(i * cw, j * ch, cw + 0.5, ch + 0.5); }
        ctx.globalAlpha = 1;
        if (d.op === "<" || d.op === ">") ctx.setLineDash([6 / k, 5 / k]);
      }
      ctx.beginPath();
      const lerp = (a, b) => a / (a - b);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = gx[j * (cols + 1) + i], b = gx[j * (cols + 1) + i + 1], c = gx[(j + 1) * (cols + 1) + i + 1], e = gx[(j + 1) * (cols + 1) + i];
        if (![a, b, c, e].every(isFinite)) continue;
        const pts = [];
        if ((a < 0) !== (b < 0)) pts.push([i + lerp(a, b), j]);
        if ((b < 0) !== (c < 0)) pts.push([i + 1, j + lerp(b, c)]);
        if ((e < 0) !== (c < 0)) pts.push([i + lerp(e, c), j + 1]);
        if ((a < 0) !== (e < 0)) pts.push([i, j + lerp(a, e)]);
        // skip sign flips across poles (huge jumps)
        if (pts.length >= 2 && Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(e)) < 1e6) {
          ctx.moveTo(pts[0][0] * cw, pts[0][1] * ch); ctx.lineTo(pts[1][0] * cw, pts[1][1] * ch);
          if (pts.length === 4) { ctx.moveTo(pts[2][0] * cw, pts[2][1] * ch); ctx.lineTo(pts[3][0] * cw, pts[3][1] * ch); }
        }
      }
      ctx.stroke(); ctx.setLineDash([]);
    } else if (d.type === "points") {
      if (row.fit && row.fit !== "none") {
        const fit = fitPoints(d.pts, row.fit); row._fit = fit;
        if (fit) { ctx.beginPath(); let pen = false; for (let i = 0; i <= N; i++) { const x = v.xmin + (v.xmax - v.xmin) * i / N, y = fit.f(x); if (!isFinite(y)) { pen = false; continue; } pen ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)); pen = true; } ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1; }
      } else row._fit = null;
      for (const [x, y] of d.pts) { ctx.beginPath(); ctx.arc(X(x), Y(y), 4.2 / Math.sqrt(k), 0, Math.PI * 2); ctx.fill(); }
    } else if (d.type === "vector") {
      const x = ev(d.c[0], []), y = ev(d.c[1], []);
      if (isFinite(x) && isFinite(y)) {
        const x0 = X(0), y0 = Y(0), x1 = X(x), y1 = Y(y), ang = Math.atan2(y1 - y0, x1 - x0), L = 11 / Math.sqrt(k);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - L * Math.cos(ang - 0.42), y1 - L * Math.sin(ang - 0.42)); ctx.lineTo(x1 - L * Math.cos(ang + 0.42), y1 - L * Math.sin(ang + 0.42)); ctx.closePath(); ctx.fill();
      }
    }
  }
  ctx.restore();
}
const G = (v, a, b) => (v < a ? a : v > b ? b : v);
export function defaultView(w, h) { const xr = 10, yr = xr * h / w; return { xmin: -xr, xmax: xr, ymin: -yr, ymax: yr }; }

// ---------- practice --> a fresh version of a problem with new numbers ----------
// Replaces whole numbers (not exponents) with nearby random values and keeps
// the versions whose answers come out reasonably tidy
export function makeVariant(line, scope) {
  install();
  const src = String(line || "");
  const nums = [];
  src.replace(/(\^\s*\(?\s*)?(\d+(?:\.\d+)?)/g, (m, pow, num, off) => { if (!pow) nums.push({ off: off + m.length - num.length, len: num.length, val: Number(num) }); return m; });
  if (!nums.length) return null;
  const rnd = v => { const span = Math.max(4, Math.round(Math.abs(v) * 0.8)); let x; do { x = Math.round(v + (Math.random() * 2 - 1) * span); } while (x === 0 || x === v && Math.random() < 0.7); return Math.max(1, Math.abs(x)); };
  let best = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    let out = src, shift = 0;
    for (const n of nums) {
      const nv = Number.isInteger(n.val) ? rnd(n.val) : +(n.val * (0.5 + Math.random())).toFixed(1);
      out = out.slice(0, n.off + shift) + nv + out.slice(n.off + n.len + shift);
      shift += String(nv).length - n.len;
    }
    if (out === src) continue;
    const a = analyze(out);
    try {
      if (a.kind === "eq" || a.kind === "solve") {
        const eq = a.kind === "eq" ? a : (splitRelation(a.body) || { lhs: a.body, rhs: "0" });
        const vars = [...new Set([...freeSymbols(eq.lhs, scope), ...freeSymbols(eq.rhs, scope)])];
        if (vars.length !== 1) return { line: out, answer: "" };
        const roots = realRoots(compileF(`(${eq.lhs})-(${eq.rhs})`, vars[0], scope));
        if (!roots.length) continue;
        const tidy = roots.every(r => Number.isInteger(r)) ? 2 : roots.every(r => niceFraction(r) || Number.isInteger(r)) ? 1 : 0;
        const cand = { line: out, answer: roots.map(r => `${vars[0]} = ${fmtNum(r).replace(/ ≈.*$/, "")}`).join(", "), tidy };
        if (!best || cand.tidy > best.tidy) best = cand;
        if (tidy === 2) break;
      } else {
        const v = M().evaluate(normalize(out), new Map(scope));
        return { line: out, answer: fmt(v) };
      }
    } catch (_) { continue; }
  }
  return best;
}
