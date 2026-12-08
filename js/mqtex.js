// Typed math (MathQuill LaTeX) <--> the plain text the math engine reads
// latexToText: \frac{1}{2}x^{2} --> ((1)/(2))x^(2)   textToLatex: the other way, for old blocks
const GREEK = { alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", epsilon: "epsilon", varepsilon: "epsilon", lambda: "lambda", mu: "mu", sigma: "sigma", omega: "omega", phi: "phi", varphi: "phi", tau: "tau", rho: "rho", theta: "theta", pi: "pi", Delta: "Delta", Omega: "ohm", eta: "eta", nu: "nu", kappa: "kappa", psi: "psi", chi: "chi", xi: "xi", zeta: "zeta" };
const FUNCS = new Set(["sin", "cos", "tan", "sec", "csc", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "ln", "log", "exp", "abs", "sqrt", "solve", "simplify", "expand", "factor", "lim", "min", "max", "floor", "ceil", "round", "mod", "gcd", "lcm", "det", "inv", "transpose", "nthRoot", "par", "colorcode", "integral", "series", "limit", "derivative"]);
const CONSTS = new Set(["pi", "theta", "Infinity", "eps0", "mu0", "qe", "kB", "c0", "hP", "NA"]);

function isUnitWord(w) { try { return w.length >= 2 && window.math && window.math.Unit.isValuelessUnit(w); } catch (_) { return false; } }

export function latexToText(src) {
  const s = String(src || "");
  let i = 0;
  const peek = () => s[i];
  const skipSp = () => { while (i < s.length && (s[i] === " " || (s[i] === "\\" && (s[i + 1] === " " || s[i + 1] === ",")))) i += s[i] === "\\" ? 2 : 1; };
  const readCmd = () => { let j = i + 1; if (!/[a-zA-Z]/.test(s[j] || "")) { const c = s.slice(i, j + 1); i = j + 1; return c; } while (j < s.length && /[a-zA-Z]/.test(s[j])) j++; const c = s.slice(i, j); i = j; return c; };
  const readGroup = () => { // after an opening {
    let depth = 1, j = i;
    while (j < s.length && depth) { if (s[j] === "\\") { j += 2; continue; } if (s[j] === "{") depth++; else if (s[j] === "}") depth--; j++; }
    const inner = s.slice(i, j - 1); i = j; return inner;
  };
  const readArg = () => { // one argument: {…}, \cmd or a single character
    skipSp();
    if (s[i] === "{") { i++; return readGroup(); }
    if (s[i] === "\\") return readCmd();
    return s[i++] || "";
  };
  // reads "\left( … \right)" (or a plain group) starting at i, returns the inside
  const readParenGroup = () => {
    skipSp();
    if (s.startsWith("\\left(", i)) { i += 6; let depth = 1, j = i; while (j < s.length) { if (s.startsWith("\\left", j)) depth++; else if (s.startsWith("\\right", j)) { depth--; if (!depth) break; } j++; } const inner = s.slice(i, j); i = j + 7; return inner; }
    if (s[i] === "{") { i++; return readGroup(); }
    return null;
  };
  let out = "";
  const add = t => { out += t; };
  let letters = ""; // a run of single letters, merged into a word only if it's a unit (5 kohm)
  const flush = () => {
    if (!letters) return;
    const before = out.trimEnd();
    if (/^(to|in)$/.test(letters) || (isUnitWord(letters) && /[\d)\s]$/.test(before || " "))) add(" " + letters + " ");
    else add(" " + letters.split("").join(" ") + " ");
    letters = "";
  };
  while (i < s.length) {
    const c = s[i];
    if (/[a-zA-Z]/.test(c)) { letters += c; i++; if (s[i] === "_") { flush(); } continue; }
    flush();
    if (c === "\\") {
      const cmd = readCmd(), name = cmd.slice(1);
      if (cmd === "\\ " || cmd === "\\," || cmd === "\\;" || cmd === "\\!" || cmd === "\\:") { add(" "); continue; }
      if (cmd === "\\{" || cmd === "\\}") { add(cmd[1] === "{" ? "(" : ")"); continue; }
      if (name === "frac") {
        const a = readArg(), b = readArg();
        if (a.trim() === "d" && /^\s*d\s*[a-zA-Z]\s*$/.test(b)) { add(` d/d${b.trim().slice(-1)} `); continue; }
        add(`((${latexToText(a)})/(${latexToText(b)}))`); continue;
      }
      if (name === "sqrt") {
        skipSp(); let n = null;
        if (s[i] === "[") { const j = s.indexOf("]", i); n = s.slice(i + 1, j); i = j + 1; }
        const a = readArg();
        add(n ? `nthRoot(${latexToText(a)}, ${latexToText(n)})` : `sqrt(${latexToText(a)})`); continue;
      }
      if (name === "int") {
        let lo = null, hi = null;
        for (let k = 0; k < 2; k++) { skipSp(); if (s[i] === "_") { i++; lo = readArg(); } else if (s[i] === "^") { i++; hi = readArg(); } }
        if (lo != null && !lo.replace(/\\[ ,]/g, "").trim()) lo = null; if (hi != null && !hi.replace(/\\[ ,]/g, "").trim()) hi = null;
        let body = s.slice(i); i = s.length;
        let v = "x"; const m = /\\?d\s*\\?\s*([a-zA-Z])\s*$/.exec(body.replace(/\\[ ,]/g, " "));
        if (m) { v = m[1]; body = body.replace(/\\[ ,]/g, " ").slice(0, m.index); }
        const b = latexToText(body).trim() || "1";
        add(lo != null && hi != null ? `integral(${b}, ${v}, ${latexToText(lo)}, ${latexToText(hi)})` : `integral(${b}, ${v})`);
        continue;
      }
      if (name === "sum") {
        let lo = null, hi = null;
        for (let k = 0; k < 2; k++) { skipSp(); if (s[i] === "_") { i++; lo = readArg(); } else if (s[i] === "^") { i++; hi = readArg(); } }
        if (lo != null && !lo.replace(/\\[ ,]/g, "").trim()) lo = null; if (hi != null && !hi.replace(/\\[ ,]/g, "").trim()) hi = null;
        const m = /^\s*([a-zA-Z])\s*=\s*(.+)$/.exec(lo || ""), body = latexToText(s.slice(i)).trim(); i = s.length;
        add(m ? `series(${body}, ${m[1]}, ${latexToText(m[2])}, ${latexToText(hi || "10")})` : `series(${body}, n, 1, ${latexToText(hi || "10")})`); continue;
      }
      if (name === "lim") {
        skipSp(); let v = "x", at = "0";
        if (s[i] === "_") { i++; const g = readArg(); const m = /^\s*([a-zA-Z])\s*(?:\\to|\\rightarrow|->|→)\s*(.+)$/.exec(g); if (m) { v = m[1]; at = latexToText(m[2]).trim(); } }
        const body = latexToText(s.slice(i)).trim(); i = s.length;
        add(`limit(${body}, ${v}, ${at})`); continue;
      }
      if (name === "log") {
        skipSp();
        if (s[i] === "_") { i++; const base = readArg(); const g = readParenGroup(); const x = g != null ? latexToText(g) : latexToText(readArg()); add(`(ln(${x})/ln(${latexToText(base)}))`); continue; }
        add(" log"); continue;
      }
      if (name === "left") { const d = s[i]; if (d === "|") { i++; add("abs("); continue; } if (s.startsWith("\\{", i)) { i += 2; add("("); continue; } i++; add(d === "[" ? "[" : "("); continue; }
      if (name === "right") { const d = s[i]; if (s.startsWith("\\}", i)) { i += 2; add(")"); continue; } i++; add(d === "]" ? "]" : ")"); continue; }
      if (name === "cdot" || name === "times") { add("*"); continue; }
      if (name === "div") { add("/"); continue; }
      if (name === "pm") { add("+"); continue; }
      if (name === "le" || name === "leq") { add("<="); continue; }
      if (name === "ge" || name === "geq") { add(">="); continue; }
      if (name === "ne" || name === "neq") { add("!="); continue; }
      if (name === "to" || name === "rightarrow") { add("->"); continue; }
      if (name === "infty") { add(" Infinity "); continue; }
      if (name === "degree") { add(" deg "); continue; }
      if (name === "operatorname" || name === "text" || name === "textrm" || name === "mathrm") { const w = readArg(); add(" " + (name === "operatorname" ? w : w) + " "); continue; }
      if (name === "parallel") { add(" || "); continue; }
      if (GREEK[name]) { add(" " + GREEK[name] + " "); continue; }
      if (FUNCS.has(name) || /^arc/.test(name)) {
        skipSp();
        if (s[i] === "^" && /^(sin|cos|tan|sec|csc|cot|sinh|cosh|tanh|ln|log|arcsin|arccos|arctan)$/.test(name)) {
          i++; const pw = latexToText(readArg()).trim();
          const g = readParenGroup(); const inner = g != null ? latexToText(g) : latexToText(readArg());
          if (pw === "-1" && /^(sin|cos|tan)$/.test(name)) add(` a${name}(${inner})`);
          else add(` (${name}(${inner}))^(${pw})`);
          continue;
        }
        add(" " + name); continue;
      }
      add(" " + name + " "); continue;
    }
    if (c === "^") { i++; const a = readArg(); const t = latexToText(a).trim(); add(/^[a-zA-Z0-9.]+$/.test(t) && t.length === 1 ? `^${t}` : `^(${t})`); continue; }
    if (c === "_") { i++; const a = readArg(); add("_" + latexToText(a).replace(/\s+/g, "")); continue; }
    if (c === "{") { i++; add("(" + latexToText(readGroup()) + ")"); continue; }
    if (c === "}") { i++; continue; }
    if (c === "~") { i++; add(" "); continue; }
    add(c); i++;
  }
  flush();
  // tidy: "x _1" --> "x_1", spaces around operators, function names glued to their brackets
  let t = out.replace(/\s+_/g, "_").replace(/\s+/g, " ").replace(/\s*([()\[\],^*/=<>+])\s*/g, "$1").replace(/(\w) (?=\()/g, "$1").trim();
  t = t.replace(/\b(sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp)\s+(?=[a-zA-Z0-9])/g, "$1 ");
  t = t.replace(/\bd\/d([a-zA-Z])(?=\S)/g, "d/d$1 ");
  t = t.replace(/^(solve|simplify|expand|factor|truth|kmap|logic)(?=\S)/, "$1 ");
  t = t.replace(/\b0\s*([bxo])\s*([0-9a-fA-F](?:\s*[0-9a-fA-F])*)/g, (m, p, d) => "0" + p + d.replace(/\s+/g, ""));
  // math.js reads "2 x" fine, but letters glued to brackets like "x(" would look like a function call --> make the product explicit
  t = t.replace(/\b([a-zA-Z])\(/g, (m, l, off) => { const before = t.slice(0, off); return /[a-zA-Z_]$/.test(before) || "fghkFGHDPQ".includes(l) ? m : `${l}*(`; });
  t = t.replace(/\)\(/g, ")*(");
  return t;
}

// plain text --> LaTeX (best effort, used when an older block opens in the typed editor)
export function textToLatex(text, CAS) {
  let s = String(text || "").trim();
  if (!s) return "";
  let m;
  if ((m = /^(solve|simplify|expand|factor)\s+(.*)$/i.exec(s))) return `\\operatorname{${m[1].toLowerCase()}}\\ ${textToLatex(m[2], CAS)}`;
  if ((m = /^d\/d([a-zA-Z])\s*(.+)$/.exec(s))) return `\\frac{d}{d${m[1]}}\\left(${textToLatex(m[2], CAS)}\\right)`;
  try {
    const math = window.math, norm = s;
    const rel = /(<=|>=|!=|=|<|>)/.exec(norm);
    const conv = part => {
      const n = math.parse(part.replace(/\blog\s*\(/g, "log10(").replace(/\bln\s*\(/g, "log(").replace(/π/g, "pi").replace(/·/g, "*").replace(/−/g, "-"));
      if (n.isFunctionNode && n.fn.name === "integral") { const a = n.args.map(x => x.toString()); return a.length >= 4 ? `\\int_{${conv(a[2])}}^{${conv(a[3])}}${conv(a[0])}d${a[1]}` : `\\int ${conv(a[0])}d${a[1] || "x"}`; }
      if (n.isFunctionNode && n.fn.name === "limit") { const a = n.args.map(x => x.toString()); return `\\lim_{${a[1]}\\to ${conv(a[2])}}${conv(a[0])}`; }
      return CAS.tex(n).replace(/\\operatorname\{([A-Za-z])\}/g, "$1");
    };
    if (rel && !/^(integral|limit)\(/.test(norm)) { const op = rel[1], k = rel.index; return `${conv(norm.slice(0, k))}${{ "<=": "\\le ", ">=": "\\ge ", "!=": "\\ne ", "=": "=", "<": "<", ">": ">" }[op]}${conv(norm.slice(k + op.length))}`; }
    return conv(norm);
  } catch (_) { return `\\text{${s.replace(/[{}\\]/g, "")}}`; }
}

// LaTeX --> readable text for drawing on the canvas: \frac{x^{3}}{3} --> x³/3, \int_{0}^{1} --> ∫₀¹
const SUP_T = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "n": "ⁿ", "x": "ˣ", "i": "ⁱ", "(": "⁽", ")": "⁾", "=": "⁼" };
const SUB_T = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋", "=": "₌", "(": "₍", ")": "₎" };
const UNI = { pi: "π", theta: "θ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", lambda: "λ", mu: "μ", sigma: "σ", omega: "ω", Omega: "Ω", phi: "φ", tau: "τ", rho: "ρ", epsilon: "ε", infty: "∞",
  cdot: "·", times: "×", pm: "±", to: "→", rightarrow: "→", Rightarrow: "⇒", approx: "≈", ne: "≠", neq: "≠", le: "≤", leq: "≤", ge: "≥", geq: "≥", int: "∫", quad: "   ", qquad: "     " };
export function texToPlain(src) {
  const s = String(src || "");
  let i = 0, out = "";
  const readGroup = () => { let depth = 1, j = i; while (j < s.length && depth) { if (s[j] === "\\") { j += 2; continue; } if (s[j] === "{") depth++; else if (s[j] === "}") depth--; j++; } const inner = s.slice(i, j - 1); i = j; return inner; };
  const readCmd = () => { let j = i + 1; if (!/[a-zA-Z]/.test(s[j] || "")) { const c = s.slice(i, j + 1); i = j + 1; return c; } while (j < s.length && /[a-zA-Z]/.test(s[j])) j++; const c = s.slice(i, j); i = j; return c; };
  const readArg = () => { while (s[i] === " ") i++; if (s[i] === "{") { i++; return readGroup(); } if (s[i] === "\\") return readCmd(); return s[i++] || ""; };
  const simple = t => /^[\w.πθ⁰¹²³⁴⁵⁶⁷⁸⁹ⁿˣ√∞]+$/.test(t) || /^[a-zA-Z]+\([^()]*\)$/.test(t) || /^\(.*\)$/.test(t) && !/\)\s*[^)]*\(/.test(t.slice(1, -1));
  const wrap = t => simple(t) ? t : `(${t})`;
  const script = (t, map, mark) => { t = t.trim(); return t && [...t].every(ch => map[ch]) ? [...t].map(ch => map[ch]).join("") : (t.length === 1 ? mark + t : `${mark}(${t})`); };
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const cmd = readCmd(), name = cmd.slice(1);
      if (cmd === "\\ " || cmd === "\\," || cmd === "\\;" || cmd === "\\:" || cmd === "\\!") { out += " "; continue; }
      if (cmd === "\\{" || cmd === "\\}") { out += cmd[1]; continue; }
      if (name === "frac") { const a = texToPlain(readArg()), b = texToPlain(readArg()); out += a === "d" && /^d\w$/.test(b) ? `d/${b} ` : `${wrap(a)}/${wrap(b)} `; continue; }
      if (name === "sqrt") { let n = ""; if (s[i] === "[") { const j = s.indexOf("]", i); n = s.slice(i + 1, j); i = j + 1; } const a = texToPlain(readArg()); out += (n ? script(n, SUP_T, "^") : "") + "√" + wrap(a); continue; }
      if (name === "left" || name === "right") { if (s.startsWith("\\{", i) || s.startsWith("\\}", i)) { out += s[i + 1]; i += 2; } else if (s[i] === ".") i++; else out += s[i++] || ""; continue; }
      if (name === "lim") { out += "lim "; if (s[i] === "_") { i++; out += " " + texToPlain(readArg()) + " "; } continue; }
      if (name === "operatorname" || name === "text" || name === "textrm" || name === "mathrm") { out += texToPlain(readArg()); continue; }
      if (name === "displaystyle" || name === "limits") continue;
      if (UNI[name]) { out += UNI[name]; continue; }
      out += name; continue;
    }
    if (c === "^") { i++; out += script(texToPlain(readArg()), SUP_T, "^"); if (/[\w(\\]/.test(s[i] || "") && /[∫⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]$/.test(out) && /∫\S*$/.test(out)) out += " "; continue; }
    if (c === "_") { i++; out += script(texToPlain(readArg()), SUB_T, "_"); continue; }
    if (c === "{") { i++; out += texToPlain(readGroup()); continue; }
    if (c === "}") { i++; continue; }
    if (c === "~") { i++; out += " "; continue; }
    if (c === "-") { out += "−"; i++; continue; }
    if (c === "*") { out += "·"; i++; continue; }
    out += c; i++;
  }
  return out.replace(/\s+/g, " ").replace(/\s*([=≈⇒])\s*/g, " $1 ").replace(/,(?=\S)/g, ", ").replace(/\s*([+−±])\s*/g, " $1 ").replace(/([(\[⁽])\s*([+−]) /g, "$1$2").replace(/(^|[,=→]) ?([+−]) /g, (m, a, b) => a ? a + " " + b : b).replace(/\s+,/g, ",").replace(/→\s+/g, "→").replace(/\s+([)\]])/g, "$1").replace(/\s+/g, " ").trim();
}
