// Circuit components: clean schematic symbols drawn between two points, plus
// recognition of hand-drawn resistors (zigzags) and inductors (loops).
export const PARTS = [
  ["wire", "Wire", ""], ["resistor", "Resistor", "R"], ["capacitor", "Capacitor", "C"], ["inductor", "Inductor", "L"],
  ["vsource", "DC voltage source", "V"], ["acsource", "AC source", "V"], ["isource", "Current source", "I"], ["battery", "Battery", "B"],
  ["diode", "Diode", "D"], ["led", "LED", "D"], ["switch", "Switch", "S"], ["ground", "Ground", ""]
];
export const prefixOf = kind => (PARTS.find(p => p[0] === kind) || [0, 0, ""])[2];

// Draw an item whose pts are [x1, y1, x2, y2] (or a 3-point wire) in local coordinates.
export function draw(c, it, col) {
  const P = it.pts, sw = it.sw || 2;
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = sw; c.lineCap = c.lineJoin = "round";
  if (it.kind === "wire") {
    c.beginPath(); c.moveTo(P[0], P[1]); for (let i = 2; i < P.length; i += 2) c.lineTo(P[i], P[i + 1]); c.stroke();
    for (const k of [0, P.length - 2]) { c.beginPath(); c.arc(P[k], P[k + 1], sw * 1.3, 0, Math.PI * 2); c.fill(); }
    return;
  }
  const [x1, y1, x2, y2] = P, L = Math.hypot(x2 - x1, y2 - y1) || 1, ang = Math.atan2(y2 - y1, x2 - x1);
  c.save(); c.translate(x1, y1); c.rotate(ang);
  const body = Math.min(L * 0.62, 48), b0 = (L - body) / 2, b1 = b0 + body, mid = L / 2;
  const lead = (a, b) => { c.beginPath(); c.moveTo(a, 0); c.lineTo(b, 0); c.stroke(); };
  const path = pts => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
  switch (it.kind) {
    case "resistor": {
      lead(0, b0); lead(b1, L);
      const n = 6, pts = [[b0, 0]];
      for (let i = 0; i < n; i++) pts.push([b0 + body * (i + 0.5) / n, i % 2 ? 9 : -9]);
      pts.push([b1, 0]); path(pts); break;
    }
    case "capacitor": {
      const g = 4; lead(0, mid - g); lead(mid + g, L);
      path([[mid - g, -13], [mid - g, 13]]); path([[mid + g, -13], [mid + g, 13]]); break;
    }
    case "inductor": {
      lead(0, b0); lead(b1, L);
      const n = 4, r = body / n / 2; c.beginPath();
      for (let i = 0; i < n; i++) c.arc(b0 + r * (2 * i + 1), 0, r, Math.PI, 0, false);
      c.stroke(); break;
    }
    case "vsource": case "acsource": case "isource": {
      const r = Math.min(15, body / 2); lead(0, mid - r); lead(mid + r, L);
      c.beginPath(); c.arc(mid, 0, r, 0, Math.PI * 2); c.stroke();
      c.lineWidth = Math.max(1, sw * 0.8);
      if (it.kind === "vsource") { path([[mid + r * 0.35, -r * 0.18], [mid + r * 0.35, r * 0.18]]); path([[mid + r * 0.17, 0], [mid + r * 0.53, 0]]); path([[mid - r * 0.53, 0], [mid - r * 0.17, 0]]); }
      else if (it.kind === "acsource") { c.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24, x = mid - r * 0.6 + t * r * 1.2, y = -Math.sin(t * Math.PI * 2) * r * 0.32; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
      else { path([[mid - r * 0.55, 0], [mid + r * 0.55, 0]]); path([[mid + r * 0.2, -r * 0.3], [mid + r * 0.55, 0], [mid + r * 0.2, r * 0.3]]); }
      break;
    }
    case "battery": {
      const g = 5; lead(0, mid - g * 1.5); lead(mid + g * 1.5, L);
      path([[mid - g * 1.5, -14], [mid - g * 1.5, 14]]); c.lineWidth = sw * 2; path([[mid - g * 0.5, -7], [mid - g * 0.5, 7]]);
      c.lineWidth = sw; path([[mid + g * 0.5, -14], [mid + g * 0.5, 14]]); c.lineWidth = sw * 2; path([[mid + g * 1.5, -7], [mid + g * 1.5, 7]]); break;
    }
    case "diode": case "led": {
      const h = 11; lead(0, mid - h); lead(mid + h * 0.8, L);
      c.beginPath(); c.moveTo(mid - h, -h); c.lineTo(mid + h * 0.8, 0); c.lineTo(mid - h, h); c.closePath(); c.stroke();
      path([[mid + h * 0.8, -h], [mid + h * 0.8, h]]);
      if (it.kind === "led") for (const dx of [-3, 4]) { const sx = mid + dx, sy = -h - 3; path([[sx, sy], [sx + 7, sy - 8]]); path([[sx + 3, sy - 8], [sx + 7, sy - 8], [sx + 7, sy - 4]]); }
      break;
    }
    case "switch": {
      lead(0, b0); lead(b1, L);
      c.beginPath(); c.arc(b0, 0, sw * 1.6, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(b1, 0, sw * 1.6, 0, Math.PI * 2); c.fill();
      path([[b0, 0], [b1 - 2, -body * 0.38]]); break;
    }
    case "ground": {
      lead(0, L); c.save(); c.translate(L, 0);
      path([[0, -13], [0, 13]]); path([[6, -8], [6, 8]]); path([[12, -3.5], [12, 3.5]]); c.restore(); break;
    }
  }
  c.restore();
  if (it.label) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, nx = -Math.sin(ang), ny = Math.cos(ang), off = 24;
    let lx = mx - nx * off, ly = my - ny * off;
    if (ly > my) { lx = mx + nx * off; ly = my + ny * off; } // keep labels above or to the side
    c.font = `600 13px -apple-system, "SF Pro Text", "Segoe UI", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(it.label, lx, ly);
  }
}
export function bounds(it) {
  const P = it.pts; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  const pad = (it.label ? 34 : 18) + (it.kind === "ground" ? 14 : 0);
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

// Small preview icons for the toolbar (inline SVG, trusted constants only).
export function previewSVG(kind) {
  const it = kind === "wire" ? { kind, pts: [3, 8, 16, 8, 16, 20], sw: 1.6 } : { kind, pts: [2, 12, kind === "ground" ? 14 : 30, 12], sw: 1.6 };
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 48;
  const c = cv.getContext("2d"); c.scale(2, 2);
  draw(c, it, getComputedStyle(document.documentElement).getPropertyValue("--fg").trim() || "#16181D");
  return cv.toDataURL();
}

// Recognise a hand-drawn component from a stroke's points [x, y, p, …].
export function recognize(P) {
  const pts = []; for (let i = 0; i < P.length; i += 3) pts.push([P[i], P[i + 1]]);
  if (pts.length < 12) return null;
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x; my += y; } mx /= pts.length; my /= pts.length;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of pts) { const dx = x - mx, dy = y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(ang), sa = Math.sin(ang);
  const uv = pts.map(([x, y]) => [(x - mx) * ca + (y - my) * sa, -(x - mx) * sa + (y - my) * ca]);
  const us = uv.map(p => p[0]), vs = uv.map(p => p[1]);
  const umin = Math.min(...us), umax = Math.max(...us), L = umax - umin, amp = Math.max(...vs) - Math.min(...vs);
  if (L < 50) return null;
  const turns = (arr, thr) => { let n = 0, dir = 0, last = arr[0]; for (const v of arr) { if (v - last > thr) { if (dir < 0) n++; dir = 1; last = v; } else if (last - v > thr) { if (dir > 0) n++; dir = -1; last = v; } } return n; };
  const vTurns = turns(vs, Math.max(amp * 0.4, L * 0.02)), uTurns = turns(us, L * 0.035);
  const end = u => [mx + u * ca, my + u * sa];
  const a = end(us[0] < us[us.length - 1] ? umin : umax), b = end(us[0] < us[us.length - 1] ? umax : umin);
  if (vTurns >= 5 && uTurns <= 1 && amp > L * 0.045 && amp < L * 0.6) return { kind: "resistor", pts: [...a, ...b] };
  if (uTurns >= 4 && amp > L * 0.08 && amp < L * 0.75) return { kind: "inductor", pts: [...a, ...b] };
  return null;
}
