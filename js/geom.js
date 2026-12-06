// Geometry --> item transforms, stroke outlines, shape paths, shape recognition, hit tests
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- item transforms ----------------------------------------------------
// Every item has an origin (ox, oy) in world space, a unit u (world units per local unit)
// and a rotation rot. The geometry itself lives in small local coordinates, which keeps
// rendering precise at any zoom level
export function toLocal(it, wx, wy) {
  const dx = wx - it.ox, dy = wy - it.oy, c = Math.cos(-it.rot), s = Math.sin(-it.rot);
  return { x: (dx * c - dy * s) / it.u, y: (dx * s + dy * c) / it.u };
}
export function toWorldPt(it, lx, ly) {
  const c = Math.cos(it.rot), s = Math.sin(it.rot), x = lx * it.u, y = ly * it.u;
  return { x: it.ox + x * c - y * s, y: it.oy + x * s + y * c };
}
export function localBox(it, measure) {
  if (it._lb) return it._lb;
  let b;
  if (it.t === "s") {
    const P = it.pts; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const pad = it.w * (it.pen === "brush" ? 1.1 : 0.9);
    b = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  } else if (it.t === "sh") {
    const pad = it.sw * 0.6 + (it.kind === "arrow" || it.kind === "arrow2" ? it.sw * 3 : 0);
    if (it.pts) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const P = it.pts;
      for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
      b = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
    } else b = { x0: -pad, y0: -pad, x1: it.w + pad, y1: it.h + pad };
  } else if (it.t === "tx" || it.t === "mx") {
    const m = measure(it); b = { x0: it.t === "mx" ? -10 : 0, y0: it.t === "mx" ? -6 : 0, x1: Math.max(m.w, (it.size || 20) * 0.4), y1: m.h };
  } else if (it.t === "cc") {
    const P = it.pts; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
    const pad = (it.label ? 34 : 18) + (it.kind === "ground" ? 14 : 0);
    b = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  } else {
    b = { x0: 0, y0: 0, x1: it.w, y1: it.h };
  }
  it._lb = b; return b;
}
export function worldBox(it, measure) {
  if (it._bb) return it._bb;
  const b = localBox(it, measure);
  const cs = [toWorldPt(it, b.x0, b.y0), toWorldPt(it, b.x1, b.y0), toWorldPt(it, b.x1, b.y1), toWorldPt(it, b.x0, b.y1)];
  it._bb = {
    x0: Math.min(cs[0].x, cs[1].x, cs[2].x, cs[3].x), y0: Math.min(cs[0].y, cs[1].y, cs[2].y, cs[3].y),
    x1: Math.max(cs[0].x, cs[1].x, cs[2].x, cs[3].x), y1: Math.max(cs[0].y, cs[1].y, cs[2].y, cs[3].y)
  };
  return it._bb;
}
export function corners(it, measure) {
  const b = localBox(it, measure);
  return [toWorldPt(it, b.x0, b.y0), toWorldPt(it, b.x1, b.y0), toWorldPt(it, b.x1, b.y1), toWorldPt(it, b.x0, b.y1)];
}
export function invalidateGeom(it) { it._bb = null; }
export function invalidateShape(it) { it._bb = null; it._lb = null; it._path = null; }

// ---- strokes -------------------------------------------------------------
function radiusFor(pen, w, p, t, n, i) {
  const pr = clamp(p, 0, 1);
  let r;
  switch (pen) {
    case "fountain": r = w / 2 * (0.3 + 1.2 * Math.pow(pr, 0.75)); break;
    case "ball": r = w / 2 * (0.8 + 0.35 * pr); break;
    case "pencil": r = w / 2 * (0.55 + 0.7 * pr); break;
    case "marker": r = w / 2 * (0.95 + 0.12 * pr); break;
    case "brush": {
      r = w / 2 * (0.15 + 1.9 * Math.pow(pr, 0.9));
      const k = 6, ts = Math.min(1, (i + 1) / k), te = Math.min(1, (n - i) / k);
      r *= Math.sqrt(Math.min(ts, te) * 0.85 + 0.15); break;
    }
    default: r = w / 2;
  }
  return r;
}

export function strokePath(it) {
  const P = it.pts, n = P.length / 3, w = it.w, path = new Path2D();
  const rad = new Array(n);
  for (let i = 0; i < n; i++) rad[i] = radiusFor(it.pen, w, P[i * 3 + 2], 0, n, i);
  if (n > 2 && it.pen !== "hl") { const t = rad.slice(); for (let i = 1; i < n - 1; i++) rad[i] = (t[i - 1] + 2 * t[i] + t[i + 1]) / 4; }
  if (n < 2) { path.arc(P[0], P[1], Math.max(rad[0], w * 0.35), 0, TAU); return path; }
  const L = new Array(n * 2), R = new Array(n * 2); let pnx = 0, pny = 1;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], len = Math.hypot(dx, dy);
    let nx, ny; if (len < 1e-9) { nx = pnx; ny = pny; } else { nx = -dy / len; ny = dx / len; pnx = nx; pny = ny; }
    const x = P[i * 3], y = P[i * 3 + 1], r = rad[i];
    L[i * 2] = x + nx * r; L[i * 2 + 1] = y + ny * r; R[i * 2] = x - nx * r; R[i * 2 + 1] = y - ny * r;
  }
  path.moveTo(L[0], L[1]);
  for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(L[i * 2], L[i * 2 + 1], (L[i * 2] + L[i * 2 + 2]) / 2, (L[i * 2 + 1] + L[i * 2 + 3]) / 2);
  path.lineTo(L[n * 2 - 2], L[n * 2 - 1]);
  const ex = P[n * 3 - 3], ey = P[n * 3 - 2], a1 = Math.atan2(L[n * 2 - 1] - ey, L[n * 2 - 2] - ex);
  if (it.pen === "hl") path.lineTo(R[n * 2 - 2], R[n * 2 - 1]); else path.arc(ex, ey, rad[n - 1], a1, a1 - Math.PI, true);
  for (let i = n - 2; i > 0; i--) path.quadraticCurveTo(R[i * 2], R[i * 2 + 1], (R[i * 2] + R[i * 2 - 2]) / 2, (R[i * 2 + 1] + R[i * 2 - 1]) / 2);
  path.lineTo(R[0], R[1]);
  const sx = P[0], sy = P[1], b1 = Math.atan2(R[1] - sy, R[0] - sx);
  if (it.pen === "hl") path.lineTo(L[0], L[1]); else path.arc(sx, sy, rad[0], b1, b1 - Math.PI, true);
  path.closePath();
  return path;
}

// ---- shapes ---------------------------------------------------------------
export const SHAPES = ["line", "arrow", "arrow2", "rect", "round", "ellipse", "triangle", "diamond", "star", "hexagon"];
function regular(path, w, h, pts) { pts.forEach(([x, y], i) => i ? path.lineTo(x * w, y * h) : path.moveTo(x * w, y * h)); path.closePath(); }
export function shapePath(it) {
  const p = new Path2D(), w = it.w, h = it.h;
  switch (it.kind) {
    case "line": case "arrow": case "arrow2": {
      const [x1, y1, x2, y2] = it.pts; p.moveTo(x1, y1); p.lineTo(x2, y2);
      const head = (ax, ay, bx, by) => { const a = Math.atan2(by - ay, bx - ax), L = Math.max(it.sw * 4.5, 10), s = 0.45;
        p.moveTo(bx - L * Math.cos(a - s), by - L * Math.sin(a - s)); p.lineTo(bx, by); p.lineTo(bx - L * Math.cos(a + s), by - L * Math.sin(a + s)); };
      if (it.kind !== "line") head(x1, y1, x2, y2);
      if (it.kind === "arrow2") head(x2, y2, x1, y1);
      break;
    }
    case "poly": { const P = it.pts; for (let i = 0; i < P.length; i += 2) i ? p.lineTo(P[i], P[i + 1]) : p.moveTo(P[i], P[i + 1]); p.closePath(); break; }
    case "rect": p.rect(0, 0, w, h); break;
    case "round": { const r = Math.min(w, h) * 0.18; p.roundRect ? p.roundRect(0, 0, w, h, r) : p.rect(0, 0, w, h); break; }
    case "ellipse": p.ellipse(w / 2, h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, TAU); break;
    case "triangle": regular(p, w, h, [[0.5, 0], [1, 1], [0, 1]]); break;
    case "diamond": regular(p, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]); break;
    case "hexagon": regular(p, w, h, [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]]); break;
    case "star": { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.2 : 0.5; pts.push([0.5 + Math.cos(a) * r, 0.53 + Math.sin(a) * r]); } regular(p, w, h, pts); break; }
  }
  return p;
}
export const isOpenShape = it => it.kind === "line" || it.kind === "arrow" || it.kind === "arrow2";

// ---- hit tests --------------------------------------------------------------
export function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = clamp(t, 0, 1);
  const qx = ax + t * dx - px, qy = ay + t * dy - py; return qx * qx + qy * qy;
}
const hitCtx = document.createElement("canvas").getContext("2d");
// rw = radius in world units
export function hitItem(it, wx, wy, rw, measure, pathFor) {
  const b = worldBox(it, measure);
  if (wx < b.x0 - rw || wx > b.x1 + rw || wy < b.y0 - rw || wy > b.y1 + rw) return false;
  const l = toLocal(it, wx, wy), r = rw / it.u;
  if (it.t === "s") {
    const P = it.pts, rr = r + it.w * 0.5 * (it.pen === "brush" ? 1.2 : 1), rr2 = rr * rr;
    if (P.length === 3) { const dx = P[0] - l.x, dy = P[1] - l.y; return dx * dx + dy * dy <= rr2; }
    for (let i = 3; i < P.length; i += 3) if (segDist2(l.x, l.y, P[i - 3], P[i - 2], P[i], P[i + 1]) <= rr2) return true;
    return false;
  }
  if (it.t === "sh") {
    const path = pathFor(it);
    if (it.fill && !isOpenShape(it) && hitCtx.isPointInPath(path, l.x, l.y)) return true;
    hitCtx.lineWidth = it.sw + r * 2; hitCtx.lineCap = hitCtx.lineJoin = "round";
    return hitCtx.isPointInStroke(path, l.x, l.y);
  }
  const lb = localBox(it, measure);
  return l.x >= lb.x0 - r && l.x <= lb.x1 + r && l.y >= lb.y0 - r && l.y <= lb.y1 + r;
}
export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// ---- shape recognition (hold the pen still at the end of a stroke) -----------
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  let maxD = 0, idx = 0; const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.sqrt(segDist2(pts[i][0], pts[i][1], ax, ay, bx, by)); if (d > maxD) { maxD = d; idx = i; } }
  if (maxD <= eps) return [pts[0], pts[pts.length - 1]];
  const a = rdp(pts.slice(0, idx + 1), eps), b = rdp(pts.slice(idx), eps);
  return a.slice(0, -1).concat(b);
}
function pca(pts) {
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x; my += y; } mx /= pts.length; my /= pts.length;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of pts) { const dx = x - mx, dy = y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { mx, my, ang };
}
function frameBox(pts, ang, mx, my) {
  const c = Math.cos(-ang), s = Math.sin(-ang); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { const dx = x - mx, dy = y - my, u = dx * c - dy * s, v = dx * s + dy * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  return { x0, y0, x1, y1 };
}
// Returns a shape description in the stroke's local coordinates, or null
// {kind, pts} for line/poly, or {kind, cx, cy, w, h, ang} for rect/ellipse
export function recognize(P) {
  const pts = []; for (let i = 0; i < P.length; i += 3) pts.push([P[i], P[i + 1]]);
  if (pts.length < 4) return null;
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (len < 24) return null;
  const [fx, fy] = pts[0], [lx, ly] = pts[pts.length - 1], gap = Math.hypot(lx - fx, ly - fy);
  if (gap / len > 0.9) return { kind: "line", pts: [fx, fy, lx, ly] };
  const closed = gap < Math.max(22, len * 0.18);
  if (!closed) {
    // open path made of two straight parts --> keep as a polyline? only treat it as a line if it's nearly straight
    return null;
  }
  const { mx, my, ang } = pca(pts);
  const fb = frameBox(pts, ang, mx, my);
  const a = (fb.x1 - fb.x0) / 2, b = (fb.y1 - fb.y0) / 2;
  if (a < 6 || b < 6) return null;
  const ccx = (fb.x0 + fb.x1) / 2, ccy = (fb.y0 + fb.y1) / 2;
  const c = Math.cos(-ang), s = Math.sin(-ang);
  let err = 0;
  for (const [x, y] of pts) { const dx = x - mx, dy = y - my, u = dx * c - dy * s - ccx, v = dx * s + dy * c - ccy; err += Math.abs(Math.sqrt((u * u) / (a * a) + (v * v) / (b * b)) - 1); }
  err /= pts.length;
  const diag = Math.hypot(a * 2, b * 2);
  let simp = rdp(pts, diag * 0.075);
  if (simp.length > 2 && Math.hypot(simp[0][0] - simp[simp.length - 1][0], simp[0][1] - simp[simp.length - 1][1]) < diag * 0.25) simp = simp.slice(0, -1);
  // merge corners that are really close together
  const corners = [];
  for (const p of simp) if (!corners.length || Math.hypot(p[0] - corners[corners.length - 1][0], p[1] - corners[corners.length - 1][1]) > diag * 0.12) corners.push(p);
  const cosA = Math.cos(ang), sinA = Math.sin(ang);
  const centre = { x: mx + ccx * cosA - ccy * sinA, y: my + ccx * sinA + ccy * cosA };
  if (err < 0.11 && corners.length >= 4) {
    if (a / b > 0.82 && a / b < 1.22) { const r = (a + b) / 2; return { kind: "ellipse", cx: centre.x, cy: centre.y, w: r * 2, h: r * 2, ang: 0 }; }
    return { kind: "ellipse", cx: centre.x, cy: centre.y, w: a * 2, h: b * 2, ang };
  }
  if (corners.length === 3) return { kind: "poly", pts: corners.flat() };
  if (corners.length === 4) {
    // near right angles --> clean rectangle lined up with the stroke's main axis
    let ok = true;
    for (let i = 0; i < 4; i++) {
      const p0 = corners[(i + 3) % 4], p1 = corners[i], p2 = corners[(i + 1) % 4];
      const v1x = p0[0] - p1[0], v1y = p0[1] - p1[1], v2x = p2[0] - p1[0], v2y = p2[1] - p1[1];
      const cosv = (v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
      if (Math.abs(cosv) > 0.3) ok = false;
    }
    if (ok) {
      // angle from the first edge, snapped so rectangles that are almost level come out level
      let e = Math.atan2(corners[1][1] - corners[0][1], corners[1][0] - corners[0][0]);
      e = ((e % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); if (e > Math.PI / 4) e -= Math.PI / 2;
      if (Math.abs(e) < 0.12) e = 0;
      const fb2 = frameBox(pts, e, centre.x, centre.y);
      const cx2 = centre.x + ((fb2.x0 + fb2.x1) / 2) * Math.cos(e) - ((fb2.y0 + fb2.y1) / 2) * Math.sin(e);
      const cy2 = centre.y + ((fb2.x0 + fb2.x1) / 2) * Math.sin(e) + ((fb2.y0 + fb2.y1) / 2) * Math.cos(e);
      return { kind: "rect", cx: cx2, cy: cy2, w: fb2.x1 - fb2.x0, h: fb2.y1 - fb2.y0, ang: e };
    }
    return { kind: "poly", pts: corners.flat() };
  }
  if (corners.length >= 5 && corners.length <= 8 && err > 0.09) return { kind: "poly", pts: corners.flat() };
  if (err < 0.16) return { kind: "ellipse", cx: centre.x, cy: centre.y, w: a * 2, h: b * 2, ang };
  return null;
}

// ---- colour helpers -------------------------------------------------------------
export function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return 0.5;
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
