// Step by step algebra + calculus --> derivatives, integrals, limits and equations, each with
// Symbolab style steps. Integrals get checked by differentiating the answer back, so a wrong
// antiderivative never shows up. Also does the answer formats (exact, decimal, scientific …)
const M = () => window.math;
const parse = s => typeof s === "string" ? M().parse(s) : s;
const SUPS = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };

// ---------- numbers: fractions, exact forms, formats ----------
export function toFrac(x, maxDen = 10000) {
  if (!isFinite(x)) return null;
  const s = Math.sign(x) || 1; let a = Math.abs(x);
  let h0 = 1, h1 = 0, k0 = 0, k1 = 1, b = a;
  for (let i = 0; i < 40; i++) {
    const ai = Math.floor(b), h = ai * h0 + h1, k = ai * k0 + k1;
    if (k > maxDen) break;
    h1 = h0; h0 = h; k1 = k0; k0 = k;
    if (Math.abs(a - h / k) <= 1e-11 * Math.max(1, a)) return [s * h, k];
    const f = b - ai; if (f < 1e-14) break; b = 1 / f;
  }
  return Math.abs(a - h0 / k0) <= 1e-11 * Math.max(1, a) ? [s * h0, k0] : null;
}
function toFracTol(x, maxDen, tol) { for (let d = 1; d <= maxDen; d++) { const n = Math.round(x * d); if (Math.abs(x - n / d) <= tol * Math.max(1, Math.abs(x))) return [n, d]; } return null; }
const fracStr = ([n, d]) => d === 1 ? String(n) : `${n}/${d}`;
// a rational coefficient as text that math.js can read back --> "2", "(-1/3)"
export function cnum(x) {
  if (Math.abs(x) < 1e-13) return "0";
  const f = toFrac(x, 100000);
  if (f) return f[1] === 1 ? (f[0] < 0 ? `(${f[0]})` : String(f[0])) : `(${f[0]}/${f[1]})`;
  const e = identify(x); if (e) return `(${e.plain})`;
  return `(${+x.toPrecision(12)})`;
}
const SQFREE = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30, 31, 33, 34, 35, 37, 38, 39, 41, 42, 43, 46, 47];
const isTiny = (x, y) => Math.abs(x - y) <= 1e-10 * Math.max(1, Math.abs(y));
// guesses a closed form for a decimal --> 0.7853981… becomes π/4, 1.4142… becomes √2
export function identify(x) {
  if (!isFinite(x)) return null;
  if (Math.abs(x) < 1e-13) return { plain: "0", tex: "0" };
  const coef = (f, sym, symTex) => {
    const [n, d] = f, neg = n < 0 ? "-" : "", an = Math.abs(n);
    const top = an === 1 ? sym : `${an}${sym.startsWith("sqrt") || sym.startsWith("log") ? "*" : ""}${sym}`;
    const topTex = an === 1 ? symTex : `${an}${symTex}`;
    return { plain: neg + (d === 1 ? top : `${top}/${d}`), tex: neg + (d === 1 ? topTex : `\\frac{${topTex}}{${d}}`) };
  };
  let f = toFrac(x, 1000); if (f) return { plain: fracStr(f), tex: f[1] === 1 ? String(f[0]) : `${f[0] < 0 ? "-" : ""}\\frac{${Math.abs(f[0])}}{${f[1]}}` };
  if ((f = toFrac(x / Math.PI, 100))) return coef(f, "pi", "\\pi");
  for (const n of SQFREE) if ((f = toFrac(x / Math.sqrt(n), 200))) return coef(f, `sqrt(${n})`, `\\sqrt{${n}}`);
  if ((f = toFrac(x / Math.E, 100))) return coef(f, "e", "e");
  for (const n of [2, 3, 5, 6, 7, 10]) if ((f = toFrac(x / Math.log(n), 100))) return coef(f, `log(${n})`, `\\ln\\left(${n}\\right)`);
  if ((f = toFrac(x / (Math.PI * Math.PI), 100))) return coef(f, "pi^2", "\\pi^{2}");
  for (const n of [2, 3]) if ((f = toFrac(x / (Math.PI * Math.sqrt(n)), 100))) return coef(f, `pi*sqrt(${n})`, `\\pi\\sqrt{${n}}`);
  if ((f = toFrac(x * Math.PI, 100)) && f[0] !== 0) return { plain: `${f[0]}/(${f[1] === 1 ? "" : f[1]}pi)`.replace("/(pi)", "/pi"), tex: `\\frac{${f[0]}}{${f[1] === 1 ? "" : f[1]}\\pi}` };
  for (const [c, cp, ct] of [[Math.E, "e", "e"], [Math.E * Math.E, "e^2", "e^{2}"], [Math.PI, "pi", "\\pi"], [Math.PI * Math.PI, "pi^2", "\\pi^{2}"], [Math.LN2, "log(2)", "\\ln 2"], [1 / Math.E, "e^(-1)", "e^{-1}"]]) for (let d = 1; d <= 8; d++) for (let b = -8; b <= 8; b++) {
    if (!b) continue;
    const a = x * d - b * c, ar = Math.round(a);
    if (ar !== 0 && isTiny(a, ar) && Math.abs(ar) <= 50) {
      const g = gcd(gcd(Math.abs(ar), Math.abs(b)), d), A = ar / g, B = b / g, D = d / g;
      const bs = `${Math.abs(B) === 1 ? "" : Math.abs(B) + "*"}${cp}`, bt = `${Math.abs(B) === 1 ? "" : Math.abs(B)}${ct}`;
      const num = B > 0 ? `${bs} ${A < 0 ? "-" : "+"} ${Math.abs(A)}` : `${A} - ${bs}`, numT = B > 0 ? `${bt} ${A < 0 ? "-" : "+"} ${Math.abs(A)}` : `${A} - ${bt}`;
      return D === 1 ? { plain: num, tex: numT } : { plain: `(${num})/${D}`, tex: `\\frac{${numT}}{${D}}` };
    }
  }
  // a + b√n  (things like (1 + √5)/2)
  for (const n of SQFREE.slice(0, 12)) for (let d = 1; d <= 12; d++) for (let b = -12; b <= 12; b++) {
    if (!b) continue;
    const a = x * d - b * Math.sqrt(n), ar = Math.round(a);
    if (ar !== 0 && isTiny(a, ar)) {
      const g = gcd(gcd(Math.abs(ar), Math.abs(b)), d), A = ar / g, B = b / g, D = d / g;
      const bs = `${Math.abs(B) === 1 ? "" : Math.abs(B) + "*"}sqrt(${n})`, bt = `${Math.abs(B) === 1 ? "" : Math.abs(B)}\\sqrt{${n}}`;
      const num = `${A} ${B < 0 ? "-" : "+"} ${bs}`, numT = `${A} ${B < 0 ? "-" : "+"} ${bt}`;
      return D === 1 ? { plain: num, tex: numT } : { plain: `(${num})/${D}`, tex: `\\frac{${numT}}{${D}}` };
    }
  }
  return null;
}
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
const minus = s => s.replace(/^-/, "−").replace(/e\+?(-?)(\d+)$/, (m, sg, d) => " × 10" + [...(sg + d)].map(c => SUPS[c]).join(""));
const trim0 = s => s.includes("e") ? s : s.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
function decimal(x, p) {
  const ax = Math.abs(x);
  if (ax !== 0 && (ax >= 1e12 || ax < 1e-6)) return minus(trim0(x.toExponential(p - 1)).replace(/\.?0+e/, "e"));
  return minus(trim0(x.toPrecision(p)));
}
function sciStr(x, d, eng) {
  if (x === 0) return "0";
  let e = Math.floor(Math.log10(Math.abs(x)));
  if (eng) e = Math.floor(e / 3) * 3;
  let m = x / Math.pow(10, e);
  let ms = eng ? m.toPrecision(d) : m.toFixed(Math.max(0, d - 1));
  if (!eng && Math.abs(+ms) >= 10) { e++; m = x / Math.pow(10, e); ms = m.toFixed(Math.max(0, d - 1)); }
  return minus(ms) + " × 10" + [...String(e)].map(c => SUPS[c]).join("");
}
export const FORMATS = [["auto", "Auto"], ["exact", "Exact"], ["decimal", "Decimal"], ["fixed", "Rounded"], ["sig", "Significant figures"], ["sci", "Scientific"], ["eng", "Engineering"], ["frac", "Fraction"], ["mixed", "Mixed number"], ["bin", "Binary"], ["hex", "Hexadecimal"], ["oct", "Octal"]];
export function formatNumber(x, f = {}) {
  const mode = f.mode || "auto", d = Math.max(1, Math.min(12, f.digits == null ? 4 : f.digits));
  if (Number.isNaN(x)) return "undefined";
  if (!isFinite(x)) return x > 0 ? "∞" : "−∞";
  if (Math.abs(x) < 1e-13 && !["fixed", "sig", "sci", "eng"].includes(mode)) return "0";
  const ex = () => identify(x);
  switch (mode) {
    case "exact": { const e = ex(); return e ? pretty(e.plain) : decimal(x, 12); }
    case "decimal": return decimal(x, 10);
    case "fixed": return minus(x.toFixed(Math.min(d, 10)));
    case "sig": { const ax = Math.abs(x); if (ax !== 0 && (ax >= 1e15 || ax < 1e-4)) return sciStr(x, d); const r = Number(x.toPrecision(d)), dig = Math.max(0, d - 1 - Math.floor(Math.log10(Math.abs(r) || 1))); return minus(r.toFixed(Math.min(dig, 14))); }
    case "sci": return sciStr(x, d);
    case "eng": return sciStr(x, d, true);
    case "bin": case "hex": case "oct": {
      if (!Number.isInteger(Math.round(x * 1e9) / 1e9) || Math.abs(x) > 2 ** 52) return decimal(x, 10);
      const b = { bin: 2, hex: 16, oct: 8 }[mode], n = Math.round(x), t = Math.abs(n).toString(b).toUpperCase();
      return (n < 0 ? "−" : "") + { bin: "0b", hex: "0x", oct: "0o" }[mode] + (b === 2 ? t.replace(/\B(?=(\d{4})+(?!\d))/g, " ") : t);
    }
    case "frac": { const fr = toFrac(x, 10000); return fr ? minus(fracStr(fr)) : decimal(x, 10); }
    case "mixed": { const fr = toFrac(x, 10000); if (!fr) return decimal(x, 10); const [n, dd] = fr; if (dd === 1 || Math.abs(n) < dd) return minus(fracStr(fr)); const w = Math.trunc(n / dd), r = Math.abs(n % dd); return minus(`${w} ${r}/${dd}`); }
    default: {
      if (Math.abs(x - Math.round(x)) < 1e-10 * Math.max(1, Math.abs(x)) && Math.abs(x) < 1e15) return minus(String(Math.round(x)));
      // short decimals like 2.5 stay as they are, only repeating ones get a fraction
      if (/^-?\d+\.\d{1,4}$/.test(trim0(x.toPrecision(12)))) return decimal(x, 10);
      const e = ex();
      return e ? `${pretty(e.plain)} ≈ ${decimal(x, 6)}` : decimal(x, 10);
    }
  }
}
function pretty(s) {
  return s.replace(/sqrt\((\d+)\)/g, "√$1").replace(/sqrt\(/g, "√(").replace(/\bpi\b/g, "π").replace(/log\(/g, "ln(").replace(/\*/g, "").replace(/(\d) ?([+-]) ?/g, "$1 $2 ").replace(/-/g, "−").replace(/\^2\b/g, "²");
}

// ---------- tree helpers ----------
const unparen = n => { while (n && n.isParenthesisNode) n = n.content; return n; };
export function has(n, v) { let f = false; parse(n).traverse((c, path) => { if (c.isSymbolNode && c.name === v && path !== "fn") f = true; }); return f; }
const count = (n, v) => { let k = 0; parse(n).traverse((c, path) => { if (c.isSymbolNode && c.name === v && path !== "fn") k++; }); return k; };
export function str(n) { return parse(n).toString({ parenthesis: "auto", implicit: "show" }).replace(/\s*\^\s*/g, "^").replace(/\s*\*\s*/g, "*").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")"); }
function simp(s) {
  let node = parse(s);
  const keep = new Map(); let k = 0;
  // math.js would turn log(2) or sqrt(5) into decimals --> hide them behind placeholder letters while simplifying
  node = node.transform(c => {
    const constFn = c.isFunctionNode && !freeSyms(c).length;
    const constPow = c.isOperatorNode && c.fn === "pow" && !freeSyms(c).length && !Number.isInteger(numVal(c.args[1]));
    if ((constFn || constPow) && !toFrac(numVal(c), 1000)) { const name = "zzk" + (k++); keep.set(name, c); return new (M().SymbolNode)(name); }
    return c;
  });
  try { node = M().simplify(node); } catch (_) {}
  for (const [name, c] of keep) node = node.transform(x => x.isSymbolNode && x.name === name ? c : x);
  return tidy(unparen(node));
}
// rewrites like x·(−1) --> −x, a + (−b) --> a − b, and puts numbers first in products (2x sin(x))
function bottomUp(n, f) { return f(n.map(c => bottomUp(c, f))); }
function tidy(n) {
  const m = M(), Op = (op, fn, a) => new m.OperatorNode(op, fn, a), Un = x => Op("-", "unaryMinus", [x]), Cn = v => new m.ConstantNode(v);
  const neg = x => x && x.isOperatorNode && x.fn === "unaryMinus";
  const negC = x => x && x.isConstantNode && typeof x.value === "number" && x.value < 0;
  const one = x => x && x.isConstantNode && x.value === 1;
  const rank = x => { x = unparen(x); if (x.isConstantNode) return 0; if (x.isSymbolNode && (x.name === "pi" || x.name === "e")) return 1; if (x.isOperatorNode && x.fn === "divide" && !freeSyms(x).length) return 0; if (x.isSymbolNode) return 2; if (x.isOperatorNode && x.fn === "pow" && unparen(x.args[0]).isSymbolNode && unparen(x.args[0]).name !== "e") return 2; if (!freeSyms(x).length) return 1; return 3; };
  const f = x => {
    if (!x.isOperatorNode) return x;
    const [a, b] = x.args;
    switch (x.fn) {
      case "unaryMinus": if (neg(a)) return a.args[0]; if (negC(a)) return Cn(-a.value); return x;
      case "multiply": {
        if (neg(a) && one(a.args[0])) return Un(b); if (neg(b) && one(b.args[0])) return Un(a);
        if (negC(a)) return a.value === -1 ? Un(b) : Un(f(Op("*", "multiply", [Cn(-a.value), b])));
        if (negC(b)) return b.value === -1 ? Un(a) : Un(f(Op("*", "multiply", [a, Cn(-b.value)])));
        if (neg(a)) return Un(f(Op("*", "multiply", [a.args[0], b])));
        if (neg(b)) return Un(f(Op("*", "multiply", [a, b.args[0]])));
        const fs = []; const flat = y => { y = unparen(y); if (y.isOperatorNode && y.fn === "multiply") y.args.forEach(flat); else fs.push(y); }; flat(x);
        const sorted = fs.map((y, i) => [rank(y), i, y]).sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(p => p[2]);
        return sorted.reduce((acc, y) => acc ? Op("*", "multiply", [acc, y]) : y, null);
      }
      case "divide": if (neg(a)) return Un(f(Op("/", "divide", [a.args[0], b]))); if (neg(b)) return Un(f(Op("/", "divide", [a, b.args[0]]))); if (negC(a)) return Un(Op("/", "divide", [Cn(-a.value), b])); return x;
      case "add": if (neg(b)) return Op("-", "subtract", [a, b.args[0]]); if (negC(b)) return Op("-", "subtract", [a, Cn(-b.value)]); if (neg(a) && !neg(b)) return Op("-", "subtract", [b, a.args[0]]); return x;
      case "subtract": if (neg(b)) return Op("+", "add", [a, b.args[0]]); if (negC(b)) return Op("+", "add", [a, Cn(-b.value)]); return x;
    }
    return x;
  };
  try { let cur = n; for (let i = 0; i < 3; i++) { const t = cur.toString(); cur = bottomUp(cur, f); if (cur.toString() === t) break; } return cur; } catch (_) { return n; }
}
const isNum = n => (n = unparen(n)) && (n.isConstantNode || (n.isOperatorNode && n.fn === "unaryMinus" && unparen(n.args[0]).isConstantNode));
const numVal = n => { try { const v = parse(n).evaluate(); return typeof v === "number" ? v : NaN; } catch (_) { return NaN; } };
const isConst = (n, v) => !has(n, v);
const sub = (n, v, by) => parse(n).transform(c => c.isSymbolNode && c.name === v ? parse(`(${typeof by === "string" ? by : str(by)})`) : c);

// tex for the steps --> ln for natural log, |x| for abs, e^x for exp, cleaner products
export function tex(n) {
  let node; try { node = parse(n); } catch (_) { return String(n); }
  const handler = (nd, opt) => {
    if (nd.isFunctionNode) {
      const name = nd.fn.name, a = nd.args.map(x => x.toTex(opt));
      if (name === "log" && nd.args.length === 1) return `\\ln\\left(${a[0]}\\right)`;
      if (name === "log" && nd.args.length === 2) return `\\log_{${a[1]}}\\left(${a[0]}\\right)`;
      if (name === "log10") return `\\log\\left(${a[0]}\\right)`;
      if (name === "abs") return `\\left|${a[0]}\\right|`;
      if (name === "exp") return `e^{${a[0]}}`;
      if (name === "sqrt") return `\\sqrt{${a[0]}}`;
      if (name === "cbrt") return `\\sqrt[3]{${a[0]}}`;
      if (name === "nthRoot") return `\\sqrt[${a[1]}]{${a[0]}}`;
      if (/^a(sin|cos|tan)$/.test(name)) return `\\arc${name.slice(1)}\\left(${a[0]}\\right)`;
      if (["sin", "cos", "tan", "sec", "csc", "cot", "sinh", "cosh", "tanh"].includes(name)) return `\\${name}\\left(${a[0]}\\right)`;
      if (name === "sech") return `\\operatorname{sech}\\left(${a[0]}\\right)`;
    }
    if (nd.isSymbolNode) { if (nd.name === "pi") return "\\pi"; if (nd.name === "Infinity") return "\\infty"; if (nd.name === "theta") return "\\theta"; }
  };
  node = node.transform(c => c.isOperatorNode && c.fn === "pow" && Math.abs(numVal(c.args[1]) - 0.5) < 1e-12 && freeSyms(c.args[1]).length === 0 ? new (M().FunctionNode)("sqrt", [unparen(c.args[0])]) : c);
  let t = node.toTex({ parenthesis: "auto", implicit: "hide", handler });
  t = t.replace(/\{\s*([a-zA-Z0-9])\s*\}\^/g, "$1^").replace(/~/g, " ").replace(/(\d|\}|\\pi)\s*\\cdot\s*(?=[a-zA-Z(]|\\(?:sin|cos|tan|sec|csc|cot|ln|log|sqrt|pi|left|arc|frac|theta|sinh|cosh|tanh|operatorname|mathrm))/g, "$1 ");
  t = t.trim().replace(/([{(=,])\s+/g, "$1").replace(/\s{2,}/g, " ").replace(/\{([a-zA-Z0-9])\}\^/g, "$1^").replace(/\\mathrm\{([a-zA-Z])\}/g, "$1").replace(/\\mathrm\{([a-zA-Z]+)\}/g, "\\operatorname{$1}");
  t = t.replace(/([a-zA-Z0-9}]|\\pi|\\right\))\s*\\cdot\s*(?=\\(?:sin|cos|tan|sec|csc|cot|ln|log|arc|sinh|cosh|tanh|operatorname|sqrt|left\()|e\^)/g, "$1 ");
  return t.replace(/\\cdot(?=[a-zA-Z0-9])/g, "\\cdot ");
}
const dd = v => `\\frac{d}{d${v}}`;
const step = (title, opts = {}) => Object.assign({ title }, opts);

// user defined functions (f(x) = …) --> inlined before doing algebra on them
export function inline(n, defs) {
  if (!defs || !defs.size) return parse(n);
  let node = parse(n);
  for (let k = 0; k < 5; k++) {
    let changed = false;
    node = node.transform(c => {
      if (c.isFunctionNode && defs.has(c.fn.name)) {
        const d = defs.get(c.fn.name); changed = true;
        let body = parse(d.body);
        d.params.forEach((p, i) => { body = sub(body, p, c.args[i] || parse("0")); });
        return parse(`(${str(body)})`);
      }
      return c;
    });
    if (!changed) break;
  }
  return node;
}
// e^x is clearer than exp(x), x^(1/2) is easier to work with than sqrt(x)
function canon(n) {
  return parse(n).transform(c => {
    if (c.isFunctionNode && c.fn.name === "exp") return parse(`e^(${str(c.args[0])})`);
    return c;
  });
}

// ---------- derivatives ----------
const DTAB = {
  sin: ["cos(U)", "\\frac{d}{du}\\sin(u)=\\cos(u)"], cos: ["-sin(U)", "\\frac{d}{du}\\cos(u)=-\\sin(u)"], tan: ["sec(U)^2", "\\frac{d}{du}\\tan(u)=\\sec^{2}(u)"],
  sec: ["sec(U)*tan(U)", "\\frac{d}{du}\\sec(u)=\\sec(u)\\tan(u)"], csc: ["-csc(U)*cot(U)", "\\frac{d}{du}\\csc(u)=-\\csc(u)\\cot(u)"], cot: ["-csc(U)^2", "\\frac{d}{du}\\cot(u)=-\\csc^{2}(u)"],
  asin: ["1/sqrt(1-U^2)", "\\frac{d}{du}\\arcsin(u)=\\frac{1}{\\sqrt{1-u^{2}}}"], acos: ["-1/sqrt(1-U^2)", "\\frac{d}{du}\\arccos(u)=-\\frac{1}{\\sqrt{1-u^{2}}}"], atan: ["1/(1+U^2)", "\\frac{d}{du}\\arctan(u)=\\frac{1}{1+u^{2}}"],
  sinh: ["cosh(U)", "\\frac{d}{du}\\sinh(u)=\\cosh(u)"], cosh: ["sinh(U)", "\\frac{d}{du}\\cosh(u)=\\sinh(u)"], tanh: ["sech(U)^2", "\\frac{d}{du}\\tanh(u)=\\operatorname{sech}^{2}(u)"],
  log: ["1/U", "\\frac{d}{du}\\ln(u)=\\frac{1}{u}"], log10: ["1/(U*log(10))", "\\frac{d}{du}\\log(u)=\\frac{1}{u\\ln(10)}"],
  sqrt: ["1/(2*sqrt(U))", "\\frac{d}{du}\\sqrt{u}=\\frac{1}{2\\sqrt{u}}"], abs: ["U/abs(U)", "\\frac{d}{du}|u|=\\frac{u}{|u|}"], cbrt: ["1/(3*cbrt(U)^2)", "\\frac{d}{du}\\sqrt[3]{u}=\\frac{1}{3\\sqrt[3]{u^{2}}}"],
  exp: ["exp(U)", "\\frac{d}{du}e^{u}=e^{u}"]
};
function sumTerms(n) {
  n = unparen(n);
  if (n.isOperatorNode && (n.fn === "add" || n.fn === "subtract") && n.args.length === 2) {
    const [a, b] = n.args, right = sumTerms(b).map(([s, t]) => [n.fn === "subtract" ? -s : s, t]);
    return [...sumTerms(a), ...right];
  }
  return [[1, n]];
}
const joinTerms = ts => ts.length ? ts.map(([s, t], i) => (i === 0 ? (s < 0 ? "-" : "") : (s < 0 ? " - " : " + ")) + `(${str(t)})`).join("") : "0";
function deriv(n, v) {
  n = unparen(n);
  const head = `${dd(v)}\\left(${tex(n)}\\right)`;
  const done = (r, title, extra = {}) => { const res = simp(r); return { r: res, steps: [step(title, Object.assign({ math: `${head}=${tex(res)}` }, extra))] }; };
  if (isConst(n, v)) return done("0", "Derivative of a constant", { rule: `${dd(v)}\\left(c\\right)=0` });
  if (n.isSymbolNode) return done("1", `Derivative of ${v}`, { rule: `${dd(v)}\\left(${v}\\right)=1` });
  if (n.isOperatorNode) {
    const [a, b] = n.args;
    if (n.fn === "unaryPlus") return deriv(a, v);
    if (n.fn === "unaryMinus") { const d = deriv(a, v); return done(`-(${str(d.r)})`, "Take the minus sign out", { sub: d.steps }); }
    if (n.fn === "add" || n.fn === "subtract") {
      const ts = sumTerms(n), ds = ts.map(([s, t]) => [s, deriv(t, v)]);
      return done(joinTerms(ds.map(([s, d]) => [s, d.r])), "Apply the sum rule", { rule: `(f\\pm g)'=f'\\pm g'`, sub: ds.flatMap(([, d]) => d.steps) });
    }
    if (n.fn === "multiply") {
      if (isConst(a, v)) { const d = deriv(b, v); return done(`(${str(a)})*(${str(d.r)})`, "Take the constant out", { rule: `(c\\cdot f)'=c\\cdot f'`, sub: d.steps }); }
      if (isConst(b, v)) { const d = deriv(a, v); return done(`(${str(b)})*(${str(d.r)})`, "Take the constant out", { rule: `(c\\cdot f)'=c\\cdot f'`, sub: d.steps }); }
      const da = deriv(a, v), db = deriv(b, v);
      return done(`(${str(da.r)})*(${str(b)}) + (${str(a)})*(${str(db.r)})`, "Apply the product rule", { rule: `(f\\cdot g)'=f'\\cdot g+f\\cdot g'`, note: `f=${tex(a)},\\ g=${tex(b)}`, sub: [...da.steps, ...db.steps] });
    }
    if (n.fn === "divide") {
      if (isConst(b, v)) { const d = deriv(a, v); return done(`(${str(d.r)})/(${str(b)})`, "Take the constant out", { rule: `\\left(\\frac{f}{c}\\right)'=\\frac{f'}{c}`, sub: d.steps }); }
      const da = deriv(a, v), db = deriv(b, v);
      return done(`((${str(da.r)})*(${str(b)}) - (${str(a)})*(${str(db.r)}))/(${str(b)})^2`, "Apply the quotient rule", { rule: `\\left(\\frac{f}{g}\\right)'=\\frac{f'\\cdot g-f\\cdot g'}{g^{2}}`, note: `f=${tex(a)},\\ g=${tex(b)}`, sub: [...da.steps, ...db.steps] });
    }
    if (n.fn === "pow") {
      const base = unparen(a), ex = b;
      if (!has(ex, v)) {
        if (base.isSymbolNode && base.name === v) return done(`(${str(ex)})*${v}^((${str(ex)})-1)`, "Apply the power rule", { rule: `${dd(v)}\\left(${v}^{n}\\right)=n\\cdot ${v}^{n-1}` });
        const d = deriv(base, v);
        return done(`(${str(ex)})*(${str(base)})^((${str(ex)})-1)*(${str(d.r)})`, "Apply the chain rule with the power rule", { rule: `\\frac{d}{dx}\\left(u^{n}\\right)=n\\cdot u^{n-1}\\cdot u'`, note: `u=${tex(base)}`, sub: d.steps });
      }
      if (!has(base, v)) {
        const d = deriv(ex, v), isE = base.isSymbolNode && base.name === "e";
        if (isE) return done(`e^(${str(ex)})*(${str(d.r)})`, ex.isSymbolNode ? "Derivative of eˣ" : "Apply the chain rule", { rule: `\\frac{d}{dx}\\left(e^{u}\\right)=e^{u}\\cdot u'`, sub: ex.isSymbolNode ? [] : d.steps });
        return done(`(${str(base)})^(${str(ex)})*log(${str(base)})*(${str(d.r)})`, "Exponential rule", { rule: `\\frac{d}{dx}\\left(a^{u}\\right)=a^{u}\\ln(a)\\cdot u'`, sub: d.steps });
      }
      const d = deriv(parse(`e^((${str(ex)})*log(${str(base)}))`), v);
      return { r: simp(`(${str(base)})^(${str(ex)})*((${str(deriv(parse(`(${str(ex)})*log(${str(base)})`), v).r)}))`), steps: [step("Rewrite as an exponential", { rule: `f^{g}=e^{g\\ln f}`, sub: d.steps })] };
    }
  }
  if (n.isFunctionNode && DTAB[n.fn.name] && n.args.length === 1) {
    const u = unparen(n.args[0]), [tpl, rule] = DTAB[n.fn.name];
    const outer = tpl.replace(/U/g, `(${str(u)})`);
    if (u.isSymbolNode && u.name === v) return done(outer, "Use the common derivative", { rule: rule.replace(/u/g, v) });
    const d = deriv(u, v);
    return done(`(${outer})*(${str(d.r)})`, "Apply the chain rule", { rule: `\\frac{d}{dx}f(u)=f'(u)\\cdot u'`, note: `u=${tex(u)}`, sub: [step("Common derivative", { rule }), ...d.steps] });
  }
  if (n.isFunctionNode && n.fn.name === "log" && n.args.length === 2) return deriv(parse(`log(${str(n.args[0])})/log(${str(n.args[1])})`), v);
  if (n.isFunctionNode && n.fn.name === "nthRoot") return deriv(parse(`(${str(n.args[0])})^(1/(${str(n.args[1])}))`), v);
  throw new Error(`Can't differentiate ${str(n)} yet`);
}
export function differentiate(expr, v = "x", defs) {
  const n = canon(inline(expr, defs));
  const d = deriv(n, v);
  let r = d.r; try { r = simp(r); } catch (_) {}
  return { result: str(r), tex: tex(r), steps: [step("Differentiate", { math: `${dd(v)}\\left(${tex(n)}\\right)` }), ...d.steps, step("Answer", { math: `${dd(v)}\\left(${tex(n)}\\right)=${tex(r)}`, final: true })] };
}

// ---------- integrals ----------
const I = (n, v) => `\\int ${tex(n)}\\,d${v}`;
const lnabs = s => `log(abs(${s}))`;
function linearIn(u, v) { // u = a·v + b  -->  a (or null)
  try { const d = M().derivative(u, v); if (has(d, v)) return null; const a = numVal(d); return isFinite(a) && a !== 0 ? a : null; } catch (_) { return null; }
}
function freeSyms(n) { const out = new Set(); parse(n).traverse((c, path) => { if (c.isSymbolNode && path !== "fn" && !["e", "pi", "Infinity", "i"].includes(c.name)) out.add(c.name); }); return [...out]; }
const ITAB = {
  sin: ["-cos(U)", "\\int\\sin(u)\\,du=-\\cos(u)"], cos: ["sin(U)", "\\int\\cos(u)\\,du=\\sin(u)"], tan: ["-log(abs(cos(U)))", "\\int\\tan(u)\\,du=-\\ln\\left|\\cos(u)\\right|"],
  sec: ["log(abs(sec(U)+tan(U)))", "\\int\\sec(u)\\,du=\\ln\\left|\\sec(u)+\\tan(u)\\right|"], csc: ["-log(abs(csc(U)+cot(U)))", "\\int\\csc(u)\\,du=-\\ln\\left|\\csc(u)+\\cot(u)\\right|"],
  cot: ["log(abs(sin(U)))", "\\int\\cot(u)\\,du=\\ln\\left|\\sin(u)\\right|"], sinh: ["cosh(U)", "\\int\\sinh(u)\\,du=\\cosh(u)"], cosh: ["sinh(U)", "\\int\\cosh(u)\\,du=\\sinh(u)"],
  tanh: ["log(cosh(U))", "\\int\\tanh(u)\\,du=\\ln(\\cosh(u))"], log: ["U*log(U)-U", "\\int\\ln(u)\\,du=u\\ln(u)-u"], log10: ["(U*log(U)-U)/log(10)", "\\int\\log(u)\\,du=\\frac{u\\ln(u)-u}{\\ln 10}"],
  asin: ["U*asin(U)+sqrt(1-U^2)", "\\int\\arcsin(u)\\,du=u\\arcsin(u)+\\sqrt{1-u^{2}}"], acos: ["U*acos(U)-sqrt(1-U^2)", "\\int\\arccos(u)\\,du=u\\arccos(u)-\\sqrt{1-u^{2}}"],
  atan: ["U*atan(U)-log(1+U^2)/2", "\\int\\arctan(u)\\,du=u\\arctan(u)-\\frac{\\ln(1+u^{2})}{2}"], abs: ["U*abs(U)/2", "\\int|u|\\,du=\\frac{u|u|}{2}"]
};
const PTAB = { // f(u)^2 forms
  sec: ["tan(U)", "\\int\\sec^{2}(u)\\,du=\\tan(u)"], csc: ["-cot(U)", "\\int\\csc^{2}(u)\\,du=-\\cot(u)"], sech: ["tanh(U)", "\\int\\operatorname{sech}^{2}(u)\\,du=\\tanh(u)"],
  sin: ["U/2-sin(2*U)/4", "\\int\\sin^{2}(u)\\,du=\\frac{u}{2}-\\frac{\\sin(2u)}{4}"], cos: ["U/2+sin(2*U)/4", "\\int\\cos^{2}(u)\\,du=\\frac{u}{2}+\\frac{\\sin(2u)}{4}"],
  tan: ["tan(U)-U", "\\int\\tan^{2}(u)\\,du=\\tan(u)-u"]
};
// rewrites that make the tables match --> a/f becomes a·f⁻¹, √u becomes u^(1/2)
function prep(n, v) {
  let cur = parse(n);
  for (let i = 0; i < 4; i++) { const t = str(cur); cur = prep1(cur, v); if (str(cur) === t) break; }
  return cur;
}
function prep1(n, v) {
  return parse(n).transform(c => {
    if (c.isOperatorNode && c.fn === "pow" && !has(c.args[1], v)) { const b = unparen(c.args[0]); if (b.isOperatorNode && b.fn === "pow" && !has(b.args[1], v)) return parse(`(${str(b.args[0])})^((${str(b.args[1])})*(${str(c.args[1])}))`); }
    if (c.isFunctionNode && c.fn.name === "sqrt" && has(c.args[0], v)) return parse(`(${str(c.args[0])})^(1/2)`);
    if (c.isFunctionNode && c.fn.name === "cbrt" && has(c.args[0], v)) return parse(`(${str(c.args[0])})^(1/3)`);
    if (c.isFunctionNode && c.fn.name === "nthRoot" && has(c.args[0], v)) return parse(`(${str(c.args[0])})^(1/(${str(c.args[1])}))`);
    if (c.isFunctionNode && c.fn.name === "exp") return parse(`e^(${str(c.args[0])})`);
    if (c.isOperatorNode && c.fn === "divide" && !has(c.args[0], v) && has(c.args[1], v)) return parse(numVal(c.args[0]) === 1 ? `(${str(c.args[1])})^(-1)` : `(${str(c.args[0])})*(${str(c.args[1])})^(-1)`);
    return c;
  });
}
// splits a product into constant part and the part with x
function splitConst(n, v) {
  n = unparen(n);
  const fs = [];
  const walk = (m, inv) => {
    m = unparen(m);
    if (m.isOperatorNode && m.fn === "multiply") { for (const a of m.args) walk(a, inv); return; }
    if (m.isOperatorNode && m.fn === "divide") { walk(m.args[0], inv); walk(m.args[1], !inv); return; }
    if (m.isOperatorNode && m.fn === "unaryMinus") { fs.push([parse("-1"), false]); walk(m.args[0], inv); return; }
    fs.push([m, inv]);
  };
  walk(n, false);
  const build = list => { if (!list.length) return "1"; const top = list.filter(f => !f[1]).map(f => `(${str(f[0])})`).join("*") || "1", bot = list.filter(f => f[1]).map(f => `(${str(f[0])})`).join("*"); return bot ? `(${top})/(${bot})` : top; };
  const c = fs.filter(f => !has(f[0], v)), r = fs.filter(f => has(f[0], v));
  return { c: build(c), rest: build(r), factors: r };
}
function polyCoeffs(n, v) { // [c0, c1, …] or null
  try {
    const r = M().rationalize(parse(n), {}, true);
    if (r.variables.length > 1 || (r.variables.length === 1 && r.variables[0] !== v)) return null;
    if (r.denominator) return null;
    if (!r.variables.length) { const x = numVal(r.expression); return isFinite(x) ? [x] : null; }
    return r.coefficients.map(c => typeof c === "number" ? c : Number(c));
  } catch (_) { return null; }
}
function rationalParts(n, v) { // {num: [..], den: [..]} or null
  try {
    const r = M().rationalize(parse(n), {}, true);
    if (r.variables.length > 1 || (r.variables.length === 1 && r.variables[0] !== v)) return null;
    const num = polyCoeffs(r.numerator || r.expression, v), den = r.denominator ? polyCoeffs(r.denominator, v) : [1];
    return num && den ? { num, den } : null;
  } catch (_) { return null; }
}
const trimP = p => { const q = p.slice(); while (q.length > 1 && Math.abs(q[q.length - 1]) < 1e-12) q.pop(); return q; };
const deg = p => trimP(p).length - 1;
const polyStr = (p, v) => { const t = []; trimP(p).forEach((c, k) => { if (Math.abs(c) < 1e-13) return; t.push(k === 0 ? cnum(c) : `${cnum(c)}*${v}${k > 1 ? "^" + k : ""}`); }); return t.length ? t.reverse().join(" + ") : "0"; };
const polyEval = (p, x) => p.reduce((s, c, k) => s + c * Math.pow(x, k), 0);
function polyDiv(N, D) {
  N = trimP(N).slice(); D = trimP(D);
  const q = new Array(Math.max(1, N.length - D.length + 1)).fill(0);
  while (N.length >= D.length && !(N.length === 1 && Math.abs(N[0]) < 1e-14)) {
    const k = N.length - D.length, f = N[N.length - 1] / D[D.length - 1];
    q[k] = f; for (let i = 0; i < D.length; i++) N[i + k] -= f * D[i];
    N.pop(); if (!N.length) { N = [0]; break; }
  }
  return { q, r: trimP(N.length ? N : [0]) };
}
export function realPolyRoots(p) {
  p = trimP(p); const n = deg(p); if (n < 1) return [];
  if (n === 1) return [-p[0] / p[1]];
  if (n === 2) { const [c, b, a] = p, D = b * b - 4 * a * c; if (D < -1e-12) return []; if (Math.abs(D) < 1e-12) return [-b / (2 * a)]; const s = Math.sqrt(D); return [(-b - s) / (2 * a), (-b + s) / (2 * a)].sort((x, y) => x - y); }
  // Durand-Kerner on the monic polynomial, then keep the real roots
  const a = p.map(c => c / p[n]); let z = []; for (let i = 0; i < n; i++) z.push([Math.cos(2 * Math.PI * i / n + 0.4) * 1.2, Math.sin(2 * Math.PI * i / n + 0.4) * 1.2]);
  const mul = (x, y) => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]], div = (x, y) => { const d = y[0] * y[0] + y[1] * y[1]; return [(x[0] * y[0] + x[1] * y[1]) / d, (x[1] * y[0] - x[0] * y[1]) / d]; };
  for (let it = 0; it < 500; it++) {
    z = z.map((zi, i) => {
      let h = [1, 0]; // monic p at zi with Horner
      for (let k = n - 1; k >= 0; k--) h = [mul(h, zi)[0] + a[k], mul(h, zi)[1]];
      let den = [1, 0]; z.forEach((zj, j) => { if (j !== i) den = mul(den, [zi[0] - zj[0], zi[1] - zj[1]]); });
      const d = div(h, den); return [zi[0] - d[0], zi[1] - d[1]]; });
  }
  const out = [];
  for (const [re, im] of z) if (Math.abs(im) < 1e-7) { let r = re; const fr = toFrac(r, 1000); if (fr && Math.abs(polyEval(p, fr[0] / fr[1])) < 1e-9) r = fr[0] / fr[1]; if (!out.some(q => Math.abs(q - r) < 1e-7)) out.push(r); }
  return out.sort((x, y) => x - y);
}
function verifyAnti(F, f, v) {
  try {
    const cF = parse(F).compile(), cf = parse(f).compile();
    const ev = (c, x) => { try { const r = c.evaluate({ [v]: x }); return typeof r === "number" ? r : (r && Math.abs(r.im) < 1e-9 ? r.re : NaN); } catch (_) { return NaN; } };
    let ok = 0;
    for (const x of [0.37, 0.81, 1.23, 1.77, 2.31, -0.53, -1.41, 3.1, 0.13, 4.7]) {
      const y = ev(cf, x), h = 1e-5 * Math.max(1, Math.abs(x)), d = (ev(cF, x + h) - ev(cF, x - h)) / (2 * h);
      if (!isFinite(y) || !isFinite(d) || Math.abs(y) > 1e6) continue;
      if (Math.abs(d - y) > 1e-4 * Math.max(1, Math.abs(y))) return false;
      ok++;
    }
    return ok >= 3;
  } catch (_) { return false; }
}
function subName(n, v) { for (const s of ["u", "w", "t", "s"]) if (s !== v && !has(n, s)) return s; return "u0"; }

function integ(n, v, depth = 0, noParts = false) {
  if (depth > 7) return null;
  n = unparen(prep(n, v));
  const head = I(n, v);
  const done = (r, title, extra = {}) => { const res = simp(r); return { r: res, steps: [step(title, Object.assign({ math: `${head}=${tex(res)}` }, extra))] }; };
  if (!has(n, v)) return done(`(${str(n)})*${v}`, "Integral of a constant", { rule: `\\int c\\,d${v}=c\\cdot ${v}` });
  if (n.isSymbolNode) return done(`${v}^2/2`, "Apply the power rule", { rule: `\\int ${v}^{n}\\,d${v}=\\frac{${v}^{n+1}}{n+1}` });
  // sum rule
  if (n.isOperatorNode && (n.fn === "add" || n.fn === "subtract")) {
    const ts = sumTerms(n), parts = [];
    for (const [s, t] of ts) { const r = integ(t, v, depth + 1); if (!r) { parts.length = 0; break; } parts.push([s, r]); }
    if (parts.length) return done(joinTerms(parts.map(([s, r]) => [s, r.r])), "Apply the sum rule", { rule: `\\int f\\pm g\\,d${v}=\\int f\\,d${v}\\pm\\int g\\,d${v}`, sub: parts.flatMap(([, r]) => r.steps) });
  }
  if (n.isOperatorNode && n.fn === "unaryMinus") { const r = integ(n.args[0], v, depth + 1); if (r) return done(`-(${str(r.r)})`, "Take the minus sign out", { sub: r.steps }); }
  // constant multiple
  const sc = splitConst(n, v);
  if (sc.rest !== "1" && str(simp(sc.c)) !== "1") {
    const inner = simp(sc.rest), r = integ(inner, v, depth + 1, noParts);
    if (r) return done(`(${sc.c})*(${str(r.r)})`, "Take the constant out", { rule: `\\int c\\cdot f\\,d${v}=c\\int f\\,d${v}`, sub: r.steps });
  }
  // powers u^k with u linear, and exponentials a^u
  if (n.isOperatorNode && n.fn === "pow") {
    const base = unparen(n.args[0]), ex = n.args[1];
    if (has(base, v) && !has(ex, v)) {
      const a = linearIn(base, v), k = numVal(ex);
      if (a != null) {
        const isX = base.isSymbolNode;
        if (Math.abs(k + 1) < 1e-12) return done(`${lnabs(str(base))}/(${cnum(a)})`, isX ? "Use the common integral" : "Apply linear substitution", { rule: `\\int\\frac{1}{u}\\,du=\\ln|u|`, note: isX ? null : `u=${tex(base)}` });
        return done(`(${str(base)})^((${str(ex)})+1)/(((${str(ex)})+1)*(${cnum(a)}))`, isX ? "Apply the power rule" : "Apply the power rule with linear substitution", { rule: `\\int u^{n}\\,du=\\frac{u^{n+1}}{n+1},\\ n\\ne -1`, note: isX ? null : `u=${tex(base)}` });
      }
      // trig squared: sec², sin² …
      if (base.isFunctionNode && PTAB[base.fn.name] && Math.abs(k - 2) < 1e-12) {
        const u = unparen(base.args[0]), a2 = linearIn(u, v);
        if (a2 != null) return done(`(${PTAB[base.fn.name][0].replace(/U/g, `(${str(u)})`)})/(${cnum(a2)})`, base.fn.name === "sin" || base.fn.name === "cos" ? "Use the power reduction identity" : "Use the common integral", { rule: PTAB[base.fn.name][1], note: u.isSymbolNode ? null : `u=${tex(u)}` });
      }
      // odd powers of sin / cos --> peel one off, then substitute
      if (base.isFunctionNode && (base.fn.name === "sin" || base.fn.name === "cos") && Number.isInteger(k) && k >= 3 && k % 2 === 1) {
        const u = str(base.args[0]), other = base.fn.name === "sin" ? "cos" : "sin";
        const rw = parse(`(1 - ${other}(${u})^2)^${(k - 1) / 2}*${base.fn.name}(${u})`), r = integ(rw, v, depth + 1);
        if (r) return { r: r.r, steps: [step(`Use ${base.fn.name}² = 1 − ${other}²`, { rule: `\\sin^{2}+\\cos^{2}=1`, math: `${head}=${I(rw, v)}` }), ...r.steps] };
      }
      // 1/√(a − bx²) --> arcsin, 1/√(a + bx²) --> ln
      const q = polyCoeffs(base, v);
      if (q && deg(q) === 2 && Math.abs(q[1] || 0) < 1e-12 && Math.abs(k + 0.5) < 1e-12) {
        const A = q[0], B = q[2];
        if (A > 0 && B < 0) return done(`asin(sqrt(${cnum(-B / A)})*${v})/sqrt(${cnum(-B)})`, "Use the common integral", { rule: `\\int\\frac{1}{\\sqrt{a^{2}-u^{2}}}\\,du=\\arcsin\\left(\\frac{u}{a}\\right)` });
        if (B > 0) return done(`log(abs(sqrt(${cnum(B)})*${v} + sqrt(${str(base)})))/sqrt(${cnum(B)})`, "Use the common integral", { rule: `\\int\\frac{1}{\\sqrt{u^{2}+a}}\\,du=\\ln\\left|u+\\sqrt{u^{2}+a}\\right|` });
      }
    }
    if (!has(base, v) && has(ex, v)) {
      const a = linearIn(ex, v);
      if (a != null) {
        const isE = base.isSymbolNode && base.name === "e";
        if (isE) return done(`e^(${str(ex)})/(${cnum(a)})`, ex.isSymbolNode ? "Use the common integral" : "Apply linear substitution", { rule: `\\int e^{u}\\,du=e^{u}`, note: ex.isSymbolNode ? null : `u=${tex(ex)}` });
        return done(`(${str(base)})^(${str(ex)})/(log(${str(base)})*(${cnum(a)}))`, "Use the common integral", { rule: `\\int a^{u}\\,du=\\frac{a^{u}}{\\ln(a)}` });
      }
    }
  }
  // f(u) with u linear --> table
  if (n.isFunctionNode && ITAB[n.fn.name] && n.args.length === 1) {
    const u = unparen(n.args[0]), a = linearIn(u, v);
    if (a != null) {
      const out = ITAB[n.fn.name][0].replace(/U/g, `(${str(u)})`);
      const viaParts = ["log", "log10", "asin", "acos", "atan"].includes(n.fn.name);
      return done(`(${out})/(${cnum(a)})`, viaParts ? "Use the common integral (it comes from integration by parts)" : u.isSymbolNode ? "Use the common integral" : "Apply linear substitution", { rule: ITAB[n.fn.name][1], note: u.isSymbolNode ? null : `u=${tex(u)}` });
    }
  }
  // sec·tan, csc·cot, e^(au)·sin(bu) …
  const fac = sc.factors.map(f => unparen(f[0]));
  if (sc.c === "1" && fac.length === 2 && !sc.factors.some(f => f[1])) {
    const names = fac.map(f => f.isFunctionNode ? f.fn.name : f.isOperatorNode && f.fn === "pow" && unparen(f.args[0]).isSymbolNode && unparen(f.args[0]).name === "e" ? "exp" : "");
    const argOf = f => f.isFunctionNode ? unparen(f.args[0]) : unparen(f.args[1]);
    const pair = (p, q) => { const i = names.indexOf(p), j = names.indexOf(q); return i >= 0 && j >= 0 && i !== j ? [fac[i], fac[j]] : null; };
    let pr;
    if ((pr = pair("sec", "tan")) && str(argOf(pr[0])) === str(argOf(pr[1]))) { const a = linearIn(argOf(pr[0]), v); if (a != null) return done(`sec(${str(argOf(pr[0]))})/(${cnum(a)})`, "Use the common integral", { rule: `\\int\\sec(u)\\tan(u)\\,du=\\sec(u)` }); }
    if ((pr = pair("csc", "cot")) && str(argOf(pr[0])) === str(argOf(pr[1]))) { const a = linearIn(argOf(pr[0]), v); if (a != null) return done(`-csc(${str(argOf(pr[0]))})/(${cnum(a)})`, "Use the common integral", { rule: `\\int\\csc(u)\\cot(u)\\,du=-\\csc(u)` }); }
    for (const t of ["sin", "cos"]) if ((pr = pair("exp", t))) {
      const p = argOf(pr[0]), q = argOf(pr[1]), a = linearIn(p, v), b = linearIn(q, v);
      if (a != null && b != null) {
        const body = t === "sin" ? `(${cnum(a)})*sin(${str(q)}) - (${cnum(b)})*cos(${str(q)})` : `(${cnum(a)})*cos(${str(q)}) + (${cnum(b)})*sin(${str(q)})`;
        return done(`e^(${str(p)})*(${body})/(${cnum(a * a + b * b)})`, "Integrate by parts twice (the integral comes back), then solve for it", { rule: t === "sin" ? `\\int e^{ax}\\sin(bx)\\,dx=\\frac{e^{ax}(a\\sin(bx)-b\\cos(bx))}{a^{2}+b^{2}}` : `\\int e^{ax}\\cos(bx)\\,dx=\\frac{e^{ax}(a\\cos(bx)+b\\sin(bx))}{a^{2}+b^{2}}` });
      }
    }
  }
  // rational functions --> polynomial, long division, partial fractions
  const rp = rationalParts(n, v);
  if (rp) { const r = integRational(rp.num, rp.den, v, head, depth, str(n)); if (r) return r; }
  // u-substitution
  const us = uSub(n, v, depth); if (us) return us;
  const sumFactor = sc.factors.some(f => { const u = unparen(f[0]); return u.isOperatorNode && (u.fn === "add" || u.fn === "subtract"); });
  if (sumFactor) { const ex0 = expandAtoms(n, v); if (ex0 && sumTerms(ex0).length > 1) { const r = integ(ex0, v, depth + 1, noParts); if (r) return { r: r.r, steps: [step("Expand", { math: `${tex(n)}=${tex(ex0)}` }), ...r.steps] }; } }
  // integration by parts (LIATE)
  if (!noParts) { const ps = byParts(n, v, depth); if (ps) return ps; }
  // expand products like x(eˣ + 1) and try again term by term
  const ex = expandAtoms(n, v);
  if (ex && str(ex) !== str(n) && sumTerms(ex).length > 1) {
    const r = integ(ex, v, depth + 1, noParts);
    if (r) return { r: r.r, steps: [step("Expand", { math: `${tex(n)}=${tex(ex)}` }), ...r.steps] };
  }
  return null;
}
function integRational(N, D, v, head, depth, orig) {
  N = trimP(N); D = trimP(D);
  const done = (r, title, extra = {}) => { const res = simp(r); return { r: res, steps: [step(title, Object.assign({ math: `${head}=${tex(res)}` }, extra))] }; };
  if (deg(D) === 0) {
    const P = N.map(c => c / D[0]);
    const r = P.map((c, k) => Math.abs(c) < 1e-14 ? null : `${cnum(c / (k + 1))}*${v}^${k + 1}`).filter(Boolean).reverse().join(" + ") || "0";
    const expanded = polyStr(P, v);
    const steps = [];
    if (orig && str(simp(expanded)) !== str(simp(orig))) steps.push(step("Expand", { math: `${tex(parse(orig))}=${tex(simp(expanded))}` }));
    steps.push(step("Apply the power rule to each term", { rule: `\\int ${v}^{n}\\,d${v}=\\frac{${v}^{n+1}}{n+1}`, math: `${head}=${tex(simp(r))}` }));
    return { r: simp(r), steps };
  }
  if (deg(N) >= deg(D)) {
    const { q, r } = polyDiv(N, D);
    const Qs = polyStr(q, v), rest = trimP(r).length === 1 && Math.abs(r[0]) < 1e-13 ? null : `(${polyStr(r, v)})/(${polyStr(D, v)})`;
    const a = integRational(q, [1], v, I(simp(Qs), v), depth);
    const b = rest ? integRational(r, D, v, I(simp(rest), v), depth) : null;
    if (!a || (rest && !b)) return null;
    const whole = rest ? `(${str(a.r)}) + (${str(b.r)})` : str(a.r);
    return { r: simp(whole), steps: [step("Divide the polynomials (long division)", { math: `\\frac{${tex(simp(polyStr(N, v)))}}{${tex(simp(polyStr(D, v)))}}=${tex(simp(Qs))}${rest ? "+" + tex(simp(rest)) : ""}` }), ...a.steps, ...(b ? b.steps : []), step("Put the pieces together", { math: `${head}=${tex(simp(whole))}` })] };
  }
  const d = deg(D);
  if (d === 1) { const [b0, a1] = D; return done(`(${cnum(N[0] / a1)})*${lnabs(`${cnum(a1)}*${v} + ${cnum(b0)}`)}`, "Use the common integral", { rule: `\\int\\frac{1}{a${v}+b}\\,d${v}=\\frac{1}{a}\\ln|a${v}+b|` }); }
  const roots = realPolyRoots(D), lead = D[D.length - 1];
  const Dp = D.map((c, k) => c * k).slice(1);
  if (roots.length === d) { // distinct real roots
    const terms = roots.map(r => [polyEval(N, r) / polyEval(Dp, r), r]);
    const res = terms.map(([A, r]) => `(${cnum(A)})*${lnabs(`${v} - ${cnum(r)}`)}`).join(" + ");
    const pf = terms.map(([A, r]) => `(${cnum(A)})/(${v} - ${cnum(r)})`).join(" + ");
    return { r: simp(res), steps: [
      step("Factor the denominator", { math: `${tex(simp(polyStr(D, v)))}=${lead !== 1 ? cnum(lead) : ""}${roots.map(r => `\\left(${tex(simp(`${v} - ${cnum(r)}`))}\\right)`).join("")}` }),
      step("Split into partial fractions", { math: `\\frac{${tex(simp(polyStr(N, v)))}}{${tex(simp(polyStr(D, v)))}}=${tex(parse(pf))}` }),
      step("Integrate each fraction", { rule: `\\int\\frac{A}{${v}-r}\\,d${v}=A\\ln|${v}-r|`, math: `${head}=${tex(simp(res))}` })] };
  }
  if (d === 2) {
    const [c, b, a] = D, disc = b * b - 4 * a * c, [q0, p1 = 0] = N;
    if (Math.abs(disc) < 1e-12) { // a(x − r)²
      const r = -b / (2 * a), K = q0 + p1 * r;
      return done(`(${cnum(p1 / a)})*${lnabs(`${v} - ${cnum(r)}`)} - (${cnum(K / a)})/(${v} - ${cnum(r)})`, "Write the numerator around the repeated factor and integrate", { rule: `\\int\\frac{1}{(${v}-r)^{2}}\\,d${v}=-\\frac{1}{${v}-r}` });
    }
    if (disc < 0) { // complete the square --> ln + arctan
      const h = b / (2 * a), k2 = c / a - h * h, k = Math.sqrt(k2), rest = q0 - p1 * h;
      const res = `${Math.abs(p1) > 1e-14 ? `(${cnum(p1 / (2 * a))})*log(${polyStr(D, v)}) + ` : ""}(${cnum(rest / (a * k))})*atan((${v} + ${cnum(h)})/${cnum(k)})`;
      return { r: simp(res), steps: [
        step("Complete the square in the denominator", { math: `${tex(simp(polyStr(D, v)))}=${a !== 1 ? cnum(a) : ""}\\left(\\left(${tex(simp(`${v} + ${cnum(h)}`))}\\right)^{2}+${tex(parse(cnum(k2)))}\\right)` }),
        step("Split into a ln part and an arctan part", { rule: `\\int\\frac{1}{u^{2}+k^{2}}\\,du=\\frac{1}{k}\\arctan\\left(\\frac{u}{k}\\right)`, math: `${head}=${tex(simp(res))}` })] };
    }
  }
  // real roots + one irreducible quadratic --> solve for the coefficients numerically, then tidy them
  if (roots.length === d - 2 && roots.length > 0) {
    let Q = D.slice(); for (const r of roots) Q = polyDiv(Q, [-r, 1]).q;
    if (deg(Q) !== 2) return null;
    const pts = [], unknowns = roots.length + 2;
    for (let i = 0; i < unknowns + 2; i++) pts.push(roots.reduce((m, r) => Math.max(m, Math.abs(r)), 1) + 1.37 + i * 0.91);
    const rows = pts.map(x => [...roots.map(r => 1 / (x - r)), x / polyEval(Q, x), 1 / polyEval(Q, x)]), rhs = pts.map(x => polyEval(N, x) / polyEval(D, x));
    let sol; try { sol = M().lusolve(rows.slice(0, unknowns), rhs.slice(0, unknowns)).map(r => Number(r[0])); } catch (_) { return null; }
    const lin = roots.map((r, i) => `(${cnum(sol[i])})/(${v} - ${cnum(r)})`), quad = `((${cnum(sol[roots.length])})*${v} + ${cnum(sol[roots.length + 1])})/(${polyStr(Q, v)})`;
    const parts = [...lin.map(t => integ(parse(t), v, depth + 1)), integ(parse(quad), v, depth + 1)];
    if (parts.some(p => !p)) return null;
    const res = parts.map(p => `(${str(p.r)})`).join(" + ");
    return { r: simp(res), steps: [step("Split into partial fractions", { math: `\\frac{${tex(simp(polyStr(N, v)))}}{${tex(simp(polyStr(D, v)))}}=${tex(parse([...lin, quad].join(" + ")))}` }), ...parts.flatMap(p => p.steps), step("Put the pieces together", { math: `${head}=${tex(simp(res))}` })] };
  }
  return null;
}
function uSub(n, v, depth) {
  const u = subName(n, v), seen = new Set(), cands = [];
  parse(n).traverse((c, path, parent) => {
    const pick = x => { x = unparen(x); if (!has(x, v) || (x.isSymbolNode)) return; const k = str(x); if (seen.has(k) || linearIn(x, v) != null) return; seen.add(k); cands.push(x); };
    if (c.isFunctionNode) c.args.forEach(pick);
    if (c.isOperatorNode && c.fn === "pow") { pick(c.args[0]); pick(c.args[1]); }
    if (c.isOperatorNode && c.fn === "divide") pick(c.args[1]);
  });
  // also the whole of each factor, so ln(x)/x picks ln(x)
  for (const f of splitConst(n, v).factors) { const x = unparen(f[0]); if (!seen.has(str(x)) && has(x, v) && !x.isSymbolNode && linearIn(x, v) == null) { seen.add(str(x)); cands.push(x); } }
  cands.sort((a, b) => str(b).length - str(a).length);
  for (const g of cands) {
    let dg; try { dg = simp(M().derivative(g, v)); } catch (_) { continue; }
    if (str(dg) === "0") continue;
    const gs = str(simp(g));
    const replace = q => parse(q).transform(c => { if (!c.isSymbolNode && !c.isConstantNode && has(c, v)) { try { if (str(c) === str(g) || str(simp(c)) === gs) return parse(u); } catch (_) {} } return c; });
    for (const q of [parse(`(${str(n)})/(${str(dg)})`), simp(`(${str(n)})/(${str(dg)})`)]) {
      let q2; try { q2 = simp(replace(q)); } catch (_) { continue; }
      if (has(q2, v)) continue;
      const r = integ(q2, u, depth + 1);
      if (!r) continue;
      const back = simp(sub(r.r, u, `(${str(g)})`));
      return { r: back, steps: [step("Apply u-substitution", { rule: `\\int f(g(${v}))\\,g'(${v})\\,d${v}=\\int f(u)\\,du`, math: `${u}=${tex(g)},\\quad d${u}=${tex(dg)}\\,d${v}` }),
        step("Rewrite the integral in terms of " + u, { math: `${I(n, v)}=${I(q2, u)}` }), ...r.steps,
        step(`Substitute back ${u} = ${str(g)}`, { math: `=${tex(back)}` })] };
    }
  }
  return null;
}
const LIATE = f => { f = unparen(f); if (f.isFunctionNode) { const n = f.fn.name; if (n === "log" || n === "log10") return 5; if (/^a(sin|cos|tan)$/.test(n)) return 4; if (["sin", "cos", "tan", "sec", "csc", "cot", "sinh", "cosh"].includes(n)) return 2; } if (f.isOperatorNode && f.fn === "pow" && unparen(f.args[0]).isSymbolNode && unparen(f.args[0]).name === "e") return 1; return 3; };
function byParts(n, v, depth) {
  if (depth > 5) return null;
  const sc = splitConst(n, v);
  if (sc.factors.some(f => f[1])) return null;
  let facs = sc.factors.map(f => unparen(f[0]));
  if (facs.length === 1) { const f = facs[0]; if (!(f.isFunctionNode && LIATE(f) >= 4)) return null; facs = [f, parse("1")]; }
  if (facs.length < 2) return null;
  const order = facs.map((f, i) => [LIATE(f), i]).sort((a, b) => b[0] - a[0]);
  const ui = order[0][1], uN = facs[ui], dvN = simp(facs.filter((_, i) => i !== ui).map(f => `(${str(f)})`).join("*") || "1");
  if (LIATE(uN) === 3 && !polyCoeffs(uN, v)) return null;
  const Vr = integ(dvN, v, depth + 1, true); if (!Vr) return null;
  let du; try { du = simp(M().derivative(uN, v)); } catch (_) { return null; }
  const rest = simp(`(${str(Vr.r)})*(${str(du)})`);
  const R = integ(rest, v, depth + 1); if (!R) return null;
  const res = simp(`(${sc.c})*((${str(uN)})*(${str(Vr.r)}) - (${str(R.r)}))`);
  return { r: res, steps: [
    step("Apply integration by parts", { rule: `\\int u\\,dv=uv-\\int v\\,du`, math: `u=${tex(uN)},\\quad dv=${tex(dvN)}\\,d${v}` }),
    step("Find du and v", { math: `du=${tex(du)}\\,d${v},\\quad v=${tex(Vr.r)}`, sub: Vr.steps }),
    step("Plug in", { math: `${I(n, v)}=${str(simp(sc.c)) !== "1" ? tex(simp(sc.c)) : ""}\\left(${tex(tidy(parse(`(${str(uN)})*(${str(Vr.r)})`)))}-${I(rest, v)}\\right)` }),
    ...R.steps, step("Simplify", { math: `=${tex(res)}` })] };
}
// expands products of sums by treating functions like eˣ or sin(x) as single letters
function expandAtoms(n, v) {
  try {
    const key = mono => [...mono].sort((p, q) => p[0] < q[0] ? -1 : 1).map(([a, k]) => a + "^" + k).join("·");
    const mulM = (A, B) => { const out = new Map(); for (const [ka, [ma, ca]] of A) for (const [kb, [mb, cb]] of B) { const mono = new Map(ma); for (const [a, k] of mb) mono.set(a, (mono.get(a) || 0) + k); const kk = key(mono); const prev = out.get(kk); out.set(kk, [mono, (prev ? prev[1] : 0) + ca * cb]); } return out; };
    const addM = (A, B, sg) => { const out = new Map(A); for (const [kb, [mb, cb]] of B) { const prev = out.get(kb); out.set(kb, [mb, (prev ? prev[1] : 0) + sg * cb]); } return out; };
    const scaleM = (A, k) => new Map([...A].map(([kk, [mm, c]]) => [kk, [mm, c * k]]));
    const atom = x => { const nm = x.isSymbolNode ? x.name : `(${str(x)})`; const mono = new Map([[nm, 1]]); return new Map([[key(mono), [mono, 1]]]); };
    const P = x => {
      x = unparen(x);
      if (x.isConstantNode && typeof x.value === "number") return new Map([["", [new Map(), x.value]]]);
      if (x.isOperatorNode) {
        const [a, b] = x.args;
        if (x.fn === "add") return addM(P(a), P(b), 1);
        if (x.fn === "subtract") return addM(P(a), P(b), -1);
        if (x.fn === "unaryMinus") return scaleM(P(a), -1);
        if (x.fn === "unaryPlus") return P(a);
        if (x.fn === "multiply") return mulM(P(a), P(b));
        if (x.fn === "divide" && !freeSyms(b).length) { const d = numVal(b); if (isFinite(d) && d) return scaleM(P(a), 1 / d); }
        if (x.fn === "pow") { const k = numVal(b); if (Number.isInteger(k) && k >= 0 && k <= 12) { let r = new Map([["", [new Map(), 1]]]); const base = P(a); for (let i = 0; i < k; i++) r = mulM(r, base); return r; } }
      }
      return atom(x);
    };
    const poly = P(n);
    const degOf = mono => mono.get(v) || 0;
    const terms = [...poly.values()].filter(([, c]) => Math.abs(c) > 1e-13).sort((p, q) => degOf(q[0]) - degOf(p[0]));
    if (!terms.length) return parse("0");
    const out = terms.map(([mono, c]) => { const fs = [...mono].map(([a, k]) => k === 1 ? a : `${a}^${k}`); return fs.length ? (Math.abs(c - 1) < 1e-13 ? fs.join("*") : `${cnum(c)}*${fs.join("*")}`) : cnum(c); }).join(" + ");
    return tidy(parse(out));
  } catch (_) { return null; }
}
function expandAtomsOld(n, v) {
  try {
    const atoms = new Map(); let k = 0;
    const at = parse(n).transform(c => {
      if ((c.isFunctionNode) || (c.isOperatorNode && c.fn === "pow" && (has(c.args[1], v) || !Number.isInteger(numVal(c.args[1]))))) { const s = str(c); if (!atoms.has(s)) atoms.set(s, "zz" + (k++)); return parse(atoms.get(s)); }
      return c;
    });
    const r = M().rationalize(at, {}, true);
    if (r.denominator) return null;
    let out = r.expression;
    for (const [s, name] of atoms) out = sub(out, name, s);
    return simp(out);
  } catch (_) { return null; }
}
export function integrate(expr, v = "x", a = null, b = null, defs, scope) {
  const n0 = canon(inline(expr, defs));
  const r = integ(n0, v, 0);
  const F = r && verifyAnti(str(r.r), str(prep(n0, v)), v) ? r : null;
  const head = a == null ? I(n0, v) : `\\int_{${tex(parse(String(a)))}}^{${tex(parse(String(b)))}}${tex(n0)}\\,d${v}`;
  if (a == null) {
    if (!F) return { ok: false, steps: [step("Integrate", { math: head }), step("No antiderivative found", { text: "This one doesn't have an elementary antiderivative, or it needs a method Driftpad doesn't know yet. Definite integrals still work numerically." })] };
    return { ok: true, result: str(F.r), tex: tex(F.r), steps: [step("Integrate", { math: head }), ...F.steps, step("Add a constant to the solution", { math: `${I(n0, v)}=${tex(F.r)}+C`, final: true })] };
  }
  const A = typeof a === "number" ? a : numScope(a, scope), B = typeof b === "number" ? b : numScope(b, scope);
  if (F) {
    const Fa = numScope(sub(F.r, v, `(${a})`), scope), Fb = numScope(sub(F.r, v, `(${b})`), scope), val = Fb - Fa;
    const chk = midpoint(n0, v, A, B, scope);
    if (isFinite(val) && (!isFinite(chk) || Math.abs(chk - val) > 0.05 * Math.max(1, Math.abs(val)))) return { ok: false, steps: [step("Integrate", { math: head }), step("This integral is improper", { text: "The function blows up somewhere between the bounds, so F(b) − F(a) doesn't give the right answer here. It probably diverges." })] };
    if (isFinite(val)) {
      const ex = identify(val);
      return { ok: true, value: val, exact: ex, steps: [step("Integrate", { math: head }), step("First find the antiderivative", { math: `${I(n0, v)}=${tex(F.r)}`, sub: F.steps }),
        step("Evaluate between the bounds", { rule: `\\int_{a}^{b}f\\,d${v}=F(b)-F(a)`, math: `\\left[${tex(F.r)}\\right]_{${tex(parse(String(a)))}}^{${tex(parse(String(b)))}}` }),
        step("Simplify", { math: `${head}=${ex ? ex.tex : numTex(val)}${ex && !/^-?\d+$/.test(ex.plain) ? `\\approx ${numTex(val)}` : ""}`, final: true })] };
    }
  }
  const num = simpson(n0, v, A, B, scope);
  const ex = isFinite(num) ? identify(num) : null;
  return { ok: isFinite(num), value: num, exact: ex, numeric: true, steps: [step("Integrate", { math: head }), step(F ? "The antiderivative isn't defined across this interval" : "No antiderivative found, so integrate numerically", { text: "Simpson's rule with 2000 strips." }), step("Result", { math: `${head}\\approx ${numTex(num)}`, final: true })] };
}
const numTex = x => String(+x.toPrecision(10)).replace(/e\+?(-?\d+)$/, "\\times 10^{$1}");
function numScope(n, scope) { try { const r = parse(String(typeof n === "string" ? n : str(n))).evaluate(scope ? new Map(scope) : {}); return typeof r === "number" ? r : NaN; } catch (_) { return NaN; } }
function midpoint(n, v, A, B, scope) {
  const c = parse(n).compile(), N = 4000, h = (B - A) / N; let s = 0;
  for (let i = 0; i < N; i++) { const sc = new Map(scope || []); sc.set(v, A + (i + 0.5) * h); try { const r = c.evaluate(sc); s += typeof r === "number" ? r : NaN; } catch (_) { return NaN; } }
  return s * h;
}
function simpson(n, v, A, B, scope) {
  const c = parse(n).compile(), f = x => { const s = new Map(scope || []); s.set(v, x); try { const r = c.evaluate(s); return typeof r === "number" ? r : NaN; } catch (_) { return NaN; } };
  const N = 2000, h = (B - A) / N; let s = f(A) + f(B);
  for (let i = 1; i < N; i++) s += f(A + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}

// ---------- limits ----------
export function limitSteps(expr, v, a, defs, scope) {
  const n = canon(inline(expr, defs));
  const A = typeof a === "number" ? a : numScope(a, scope);
  const aT = !isFinite(A) ? (A > 0 ? "\\infty" : "-\\infty") : tex(parse(String(a)));
  const head = `\\lim_{${v}\\to ${aT}}${tex(n)}`;
  const steps = [step("Find the limit", { math: head })];
  const at = (m, x) => { const c = parse(m).compile(), s = new Map(scope || []); s.set(v, x); try { const r = c.evaluate(s); return typeof r === "number" ? r : NaN; } catch (_) { return NaN; } };
  const near = (m, x) => { if (!isFinite(x)) return [at(m, x > 0 ? 1e7 : -1e7), at(m, x > 0 ? 1e9 : -1e9)]; return [at(m, x - 1e-7), at(m, x + 1e-7)]; };
  const finish = (val, why) => { const ex = isFinite(val) ? identify(val) : null; steps.push(step(why || "Result", { math: `${head}=${!isFinite(val) ? (val > 0 ? "\\infty" : "-\\infty") : ex ? ex.tex : numTex(val)}`, final: true })); return { ok: !Number.isNaN(val), value: val, exact: ex, steps }; };
  let cur = unparen(n);
  for (let round = 0; round < 5; round++) {
    const direct = isFinite(A) ? at(cur, A) : NaN, [l, r] = near(cur, A);
    if (isFinite(A) && isFinite(direct) && Math.abs(l - direct) < 1e-4 * (1 + Math.abs(direct)) && Math.abs(r - direct) < 1e-4 * (1 + Math.abs(direct))) {
      steps.push(step(round ? "Now plug in the value" : "Plug in the value", { math: `${v}=${aT}\\ \\Rightarrow\\ ${tex(cur)}` }));
      return finish(direct);
    }
    if (cur.isOperatorNode && cur.fn === "divide") {
      const [N, D] = cur.args, nl = near(N, A), dl = near(D, A);
      const zero = p => p.every(x => Math.abs(x) < 1e-5), inf = p => p.every(x => Math.abs(x) > 1e5);
      const form = zero(nl) && zero(dl) ? "\\frac{0}{0}" : inf(nl) && inf(dl) ? "\\frac{\\infty}{\\infty}" : null;
      if (form) {
        let dN, dD; try { dN = differentiate(N, v).result; dD = differentiate(D, v).result; } catch (_) { break; }
        const next = simp(`(${dN})/(${dD})`);
        steps.push(step(`It's the ${form === "\\frac{0}{0}" ? "0/0" : "∞/∞"} form, so apply L'Hôpital's rule`, { rule: `\\lim\\frac{f}{g}=\\lim\\frac{f'}{g'}`, math: `\\lim_{${v}\\to ${aT}}\\frac{${tex(dN)}}{${tex(dD)}}` }));
        cur = next; continue;
      }
    }
    break;
  }
  // numeric fallback --> approach from both sides
  let val;
  if (!isFinite(A)) { const y1 = at(cur, A > 0 ? 1e8 : -1e8), y2 = at(cur, A > 0 ? 1e10 : -1e10); val = Math.abs(y1 - y2) < 1e-6 * (1 + Math.abs(y2)) ? y2 : Math.abs(y2) > Math.abs(y1) * 10 ? Math.sign(y2) * Infinity : y2; }
  else {
    const side = s => { let last = NaN; for (let k = 2; k <= 9; k++) { const y = at(cur, A + s * Math.pow(10, -k)); if (isFinite(y)) last = y; } return last; };
    const L = side(-1), R = side(1);
    if (Math.abs(L - R) <= 1e-5 * (1 + Math.abs(L))) val = Math.round((L + R) / 2 * 1e9) / 1e9;
    else if (Math.abs(L) > 1e6 && Math.abs(R) > 1e6 && Math.sign(L) === Math.sign(R)) val = Math.sign(L) * Infinity;
    else { steps.push(step("The left and right limits are different", { math: `\\lim_{${v}\\to ${aT}^{-}}\\approx ${numTex(L)},\\quad\\lim_{${v}\\to ${aT}^{+}}\\approx ${numTex(R)}` })); steps.push(step("So the limit doesn't exist", { final: true })); return { ok: false, steps, dne: true }; }
  }
  steps.push(step("Approach the value from both sides", { text: "Getting closer and closer to the value from the left and the right." }));
  if (isFinite(val)) for (const [k, c] of [[1, 1], [Math.E, "e"], [Math.PI, "pi"]]) { const fr = toFracTol(val / k, 12, 1e-6); if (fr) { val = fr[0] / fr[1] * k; break; } }
  return finish(val);
}

// ---------- equations ----------
function surdRoots(a, b, c) { // exact roots of ax² + bx + c with rational coefficients
  const fa = toFrac(a, 1e6), fb = toFrac(b, 1e6), fc = toFrac(c, 1e6);
  const D = b * b - 4 * a * c;
  if (!fa || !fb || !fc) return null;
  const fD = toFrac(D, 1e9); if (!fD) return null;
  const [p, q] = fD; let nInt = p * q, s = 1; // √(p/q) = √(pq)/q
  for (let k = 2; k * k <= nInt; k++) while (nInt % (k * k) === 0) { nInt /= k * k; s *= k; }
  const A = -b / (2 * a), B = s / (q * 2 * Math.abs(a));
  if (nInt === 1) return null; // rational roots, handled by factoring
  const Bs = cnum(B), As = cnum(A);
  const one = sign => `${Math.abs(A) > 1e-14 ? As + (sign < 0 ? " - " : " + ") : (sign < 0 ? "-" : "")}${B === 1 ? "" : Bs + "*"}sqrt(${nInt})`;
  return [one(-1), one(1)];
}
// moves things across the = one at a time --> exactly how you'd do it by hand
function isolate(L, R, v, steps) {
  for (let k = 0; k < 14; k++) {
    L = unparen(L);
    if (L.isSymbolNode && L.name === v) return R;
    const eq = () => `${tex(L)}=${tex(R)}`;
    if (L.isOperatorNode) {
      const [a, b] = L.args;
      if (L.fn === "unaryMinus") { L = a; R = simp(`-(${str(R)})`); steps.push(step("Multiply both sides by −1", { math: eq() })); continue; }
      if ((L.fn === "add" || L.fn === "subtract") && L.args.length === 2) {
        if (!has(b, v)) { const bs = pretty(str(b)), title = L.fn === "add" ? `Subtract ${bs} from both sides` : `Add ${bs} to both sides`; R = simp(`(${str(R)}) ${L.fn === "add" ? "-" : "+"} (${str(b)})`); L = a; steps.push(step(title, { math: eq() })); continue; }
        if (!has(a, v)) { if (L.fn === "add") { R = simp(`(${str(R)}) - (${str(a)})`); L = b; steps.push(step(`Subtract ${pretty(str(a))} from both sides`, { math: eq() })); } else { R = simp(`(${str(a)}) - (${str(R)})`); L = b; steps.push(step(`Move ${pretty(str(a))} across and flip the signs`, { math: eq() })); } continue; }
      }
      if (L.fn === "multiply") {
        if (!has(a, v)) { R = simp(`(${str(R)})/(${str(a)})`); L = b; steps.push(step(`Divide both sides by ${pretty(str(a))}`, { math: eq() })); continue; }
        if (!has(b, v)) { R = simp(`(${str(R)})/(${str(b)})`); L = a; steps.push(step(`Divide both sides by ${pretty(str(b))}`, { math: eq() })); continue; }
      }
      if (L.fn === "divide") {
        if (!has(b, v)) { R = simp(`(${str(R)})*(${str(b)})`); L = a; steps.push(step(`Multiply both sides by ${pretty(str(b))}`, { math: eq() })); continue; }
        if (!has(a, v)) { R = simp(`(${str(a)})/(${str(R)})`); L = b; steps.push(step("Flip both sides (take the reciprocal)", { math: eq() })); continue; }
      }
      if (L.fn === "pow") {
        if (!has(b, v)) {
          const kk = numVal(b);
          if (Math.abs(kk - 2) < 1e-12) { R = simp(`sqrt(${str(R)})`); L = a; steps.push(step("Take the square root of both sides (remember ±)", { math: `${tex(L)}=\\pm ${tex(R)}` })); return { plusMinus: true, L, R }; }
          R = simp(`(${str(R)})^(1/(${str(b)}))`); L = a; steps.push(step(`Raise both sides to the power 1/${pretty(str(b))}`, { math: eq() })); continue;
        }
        if (!has(a, v)) { const isE = unparen(a).isSymbolNode && unparen(a).name === "e"; R = simp(isE ? `log(${str(R)})` : `log(${str(R)})/log(${str(a)})`); L = b; steps.push(step(isE ? "Take ln of both sides" : "Take the logarithm of both sides", { math: eq() })); continue; }
      }
    }
    if (L.isFunctionNode && L.args.length === 1) {
      const inv = { log: "e^(R)", log10: "10^(R)", sqrt: "(R)^2", sin: "asin(R)", cos: "acos(R)", tan: "atan(R)", exp: "log(R)", asin: "sin(R)", acos: "cos(R)", atan: "tan(R)", cbrt: "(R)^3" }[L.fn.name];
      const word = { log: "Raise e to both sides", log10: "Raise 10 to both sides", sqrt: "Square both sides", sin: "Take arcsin of both sides", cos: "Take arccos of both sides", tan: "Take arctan of both sides", exp: "Take ln of both sides", asin: "Take sin of both sides", acos: "Take cos of both sides", atan: "Take tan of both sides", cbrt: "Cube both sides" }[L.fn.name];
      if (inv) { const fname = L.fn.name; R = simp(inv.replace("R", str(R))); L = L.args[0]; steps.push(step(word, { math: eq(), text: ["sin", "cos", "tan"].includes(fname) ? "This gives the main solution. Trig equations repeat, so add multiples of the period for the others." : undefined })); continue; }
    }
    return null;
  }
  return null;
}
export function solveSteps(lhs, rhs, v, defs, scope) {
  const Ln = canon(inline(lhs, defs)), Rn = canon(inline(rhs, defs));
  const steps = [step("Solve for " + v, { math: `${tex(Ln)}=${tex(Rn)}` })];
  const nicer = s => { if (typeof s !== "string" || !/[a-z]{2,}\(|\d\.\d{5,}/.test(s)) return s; const val = numScope(s, scope), fr = toFrac(val, 1000); if (fr) return fracStr(fr); if (!/a(sin|cos|tan)|\d\.\d{5,}/.test(s)) return s; const e = identify(val); return e ? e.plain : s; };
  const out = (sols0, extra) => { const sols = sols0.map(nicer); steps.push(step("Answer", { math: sols.length ? sols.map(s => `${v}=${typeof s === "string" ? tex(simp(s)) : numTex(s)}`).join(",\\quad ") : "\\text{no real solution}", final: true })); return Object.assign({ ok: true, sols, steps }, extra || {}); };
  const exactStr = x => { const e = identify(x); return e ? e.plain : String(+x.toPrecision(12)); };
  // v appears once --> peel it out step by step
  const inL = count(Ln, v), inR = count(Rn, v);
  if (inL + inR === 1) {
    const [L, R] = inL ? [Ln, Rn] : [Rn, Ln];
    if (!inL) steps.push(step("Swap the sides", { math: `${tex(L)}=${tex(R)}` }));
    const r = isolate(L, R, v, steps);
    if (r && r.plusMinus) {
      const r2 = isolate(r.L, r.R, v, steps), r3 = isolate(r.L, simp(`-(${str(r.R)})`), v, []);
      if (r2 && r3 && !r2.plusMinus) { const vals = [str(r3), str(r2)].filter((s, i, a) => a.indexOf(s) === i); const nums = vals.map(s => numScope(s, scope)); if (nums.some(x => Number.isNaN(x))) return out([]); return out(vals); }
    } else if (r) {
      const val = numScope(r, scope);
      if (Number.isNaN(val)) { steps.push(step("That has no real solution", { text: "The value isn't a real number (for example a log of a negative number)." })); return out([]); }
      return out([str(r)]);
    }
  }
  // polynomial --> standard form, then factor / formula
  const f = simp(`(${str(Ln)}) - (${str(Rn)})`);
  const rp = rationalParts(f, v);
  if (rp) {
    let P = trimP(rp.num); const d = deg(P);
    if (deg(rp.den) > 0) steps.push(step("Multiply both sides by the denominator", { math: `${tex(simp(polyStr(P, v)))}=0` }));
    const bad = x => deg(rp.den) > 0 && Math.abs(polyEval(rp.den, x)) < 1e-9;
    if (d === 1) {
      steps.push(step("Bring everything to one side", { math: `${tex(simp(polyStr(P, v)))}=0` }));
      const x = -P[0] / P[1];
      steps.push(step(`Move the number across, then divide by ${cnum(P[1]).replace(/[()]/g, "")}`, { math: `${v}=${tex(parse(cnum(x)))}` }));
      return out(bad(x) ? [] : [cnum(x)]);
    }
    if (d === 2) {
      const [c, b, a] = P;
      steps.push(step("Write it in standard form", { rule: `a${v}^{2}+b${v}+c=0`, math: `${tex(simp(polyStr(P, v)))}=0` }));
      const D = b * b - 4 * a * c;
      const roots = realPolyRoots(P), rational = roots.every(r => toFrac(r, 1000));
      if (D >= 0 && rational && roots.length) {
        const fs = roots.map(r => `\\left(${tex(simp(`${v} - ${cnum(r)}`))}\\right)`);
        steps.push(step("Factor", { math: `${a !== 1 ? tex(parse(cnum(a))) : ""}${roots.length === 1 ? fs[0] + "^{2}" : fs.join("")}=0` }));
        steps.push(step("Set each factor equal to zero", { math: roots.map(r => `${tex(simp(`${v} - ${cnum(r)}`))}=0`).join(",\\quad ") }));
        return out(roots.filter(r => !bad(r)).map(cnum));
      }
      steps.push(step("Use the quadratic formula", { rule: `${v}=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}`, math: `a=${tex(parse(cnum(a)))},\\ b=${tex(parse(cnum(b)))},\\ c=${tex(parse(cnum(c)))}` }));
      steps.push(step("Work out the discriminant", { math: `b^{2}-4ac=${tex(parse(cnum(D)))}` }));
      if (D < -1e-12) { steps.push(step("The discriminant is negative, so there are no real solutions", { math: `${v}=${tex(parse(cnum(-b / (2 * a))))}\\pm ${tex(parse(cnum(Math.sqrt(-D) / (2 * Math.abs(a)))))}i` })); return out([], { complex: true }); }
      const sr = surdRoots(a, b, c);
      return out(sr || roots.map(exactStr));
    }
    if (d >= 3) {
      steps.push(step("Write it in standard form", { math: `${tex(simp(polyStr(P, v)))}=0` }));
      const roots = realPolyRoots(P), rat = roots.filter(r => toFrac(r, 1000));
      if (rat.length) {
        let Q = P.slice(); for (const r of rat) Q = polyDiv(Q, [-r, 1]).q;
        steps.push(step("Find the rational roots (try factors of the constant over factors of the leading coefficient)", { math: rat.map(r => `${v}=${tex(parse(cnum(r)))}`).join(",\\ ") }));
        if (deg(Q) >= 1) steps.push(step("Divide them out", { math: `${tex(simp(polyStr(P, v)))}=${rat.map(r => `\\left(${tex(simp(`${v} - ${cnum(r)}`))}\\right)`).join("")}\\left(${tex(simp(polyStr(Q, v)))}\\right)` }));
        const others = roots.filter(r => !toFrac(r, 1000));
        if (deg(Q) === 2) { const sr = surdRoots(Q[2], Q[1], Q[0]); if (sr) { steps.push(step("Solve the quadratic left over with the formula", { math: sr.map(s => `${v}=${tex(simp(s))}`).join(",\\ ") })); return out([...rat.map(cnum), ...sr]); } }
        return out([...rat.map(cnum), ...others.map(exactStr)].filter((s, i, a) => a.indexOf(s) === i));
      }
      steps.push(step("No nice roots, so solve numerically", { text: "Found with a root-finding method." }));
      return out(roots.map(exactStr));
    }
    if (d === 0) { steps.push(step(Math.abs(P[0]) < 1e-12 ? "Both sides are always equal" : "The two sides can never be equal", { math: `${tex(parse(cnum(P[0])))}=0` })); return out([], { always: Math.abs(P[0]) < 1e-12 }); }
  }
  return { ok: false, steps };
}
// linear systems --> elimination, written out as equations
export function solveSystemSteps(eqs, vars, scope) {
  const n = vars.length;
  const fs = eqs.map(e => { const c = parse(`(${e.lhs}) - (${e.rhs})`).compile(); return vals => { const s = new Map(scope || []); vars.forEach((v, i) => s.set(v, vals[i])); const r = c.evaluate(s); return typeof r === "number" ? r : NaN; }; });
  const z = new Array(n).fill(0);
  const A = fs.map(f => vars.map((_, j) => { const e = z.slice(); e[j] = 1; return f(e) - f(z); })), b = fs.map(f => -f(z));
  for (let t = 0; t < 3; t++) { const r = vars.map(() => Math.random() * 4 - 2); for (let i = 0; i < fs.length; i++) { const lin = A[i].reduce((s, a, j) => s + a * r[j], 0) - b[i]; if (Math.abs(lin - fs[i](r)) > 1e-7 * (1 + Math.abs(lin))) return null; } }
  const eqTex = (row, rhs) => { const t = row.map((c, j) => Math.abs(c) < 1e-12 ? null : `${cnum(c)}*${vars[j]}`).filter(Boolean).join(" + ") || "0"; return `${tex(simp(t))}=${tex(parse(cnum(rhs)))}`; };
  const steps = [step("Solve the system", { math: A.map((r, i) => eqTex(r, b[i])).join(",\\quad ") })];
  const M2 = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M2[r][c]) > Math.abs(M2[p][c])) p = r;
    if (Math.abs(M2[p][c]) < 1e-12) return null;
    if (p !== c) [M2[p], M2[c]] = [M2[c], M2[p]];
    for (let r = c + 1; r < n; r++) {
      const k = M2[r][c] / M2[c][c]; if (Math.abs(k) < 1e-14) continue;
      for (let j = c; j <= n; j++) M2[r][j] -= k * M2[c][j];
      steps.push(step(`Eliminate ${vars[c]}: take ${cnum(k).replace(/[()]/g, "")} × equation ${c + 1} away from equation ${r + 1}`, { math: eqTex(M2[r].slice(0, n), M2[r][n]) }));
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M2[i][n]; for (let j = i + 1; j < n; j++) s -= M2[i][j] * x[j];
    x[i] = s / M2[i][i];
    steps.push(step(i === n - 1 ? `Solve for ${vars[i]}` : `Substitute back and solve for ${vars[i]}`, { math: `${vars[i]}=${tex(parse(cnum(x[i])))}` }));
  }
  steps.push(step("Answer", { math: vars.map((v, i) => `${v}=${tex(parse(cnum(x[i])))}`).join(",\\quad "), final: true }));
  return { ok: true, sols: vars.map((v, i) => [v, x[i]]), steps };
}
// simplify / expand / factor
export function rewriteSteps(kind, expr, v, defs) {
  const n = canon(inline(expr, defs));
  const steps = [step(kind === "factor" ? "Factor" : kind === "expand" ? "Expand" : "Simplify", { math: tex(n) })];
  let r;
  if (kind === "expand") r = expandAtoms(n, v || "x") || simp(n);
  else if (kind === "factor") {
    const vs = freeSyms(n), x = vs.length === 1 ? vs[0] : v || "x", P = polyCoeffs(n, x);
    if (P && deg(P) >= 2) {
      const roots = realPolyRoots(P).filter(q => toFrac(q, 1000)); let Q = P.slice(); for (const q of roots) Q = polyDiv(Q, [-q, 1]).q;
      if (roots.length) {
        const lead = Q.length === 1 ? Q[0] : 1, rest = Q.length === 1 ? "" : `(${polyStr(Q, x)})`;
        const s = `${lead !== 1 ? cnum(lead) + "*" : ""}${roots.map(q => `(${x} - ${cnum(q)})`).join("*")}${rest ? "*" + rest : ""}`;
        steps.push(step("Find the roots and write one factor per root", { math: roots.map(q => `${x}=${tex(parse(cnum(q)))}`).join(",\\ ") }));
        r = parse(s.replace(/- \(-/g, "+ (").replace(/\(([a-z]) - 0\)/g, "$1"));
      }
    }
    if (!r) r = simp(n);
  } else r = simp(n);
  steps.push(step("Answer", { math: `${tex(n)}=${tex(r)}`, final: true }));
  return { ok: true, result: str(r), tex: tex(r), steps };
}
export function simplifyStr(s) { return simp(s); }
