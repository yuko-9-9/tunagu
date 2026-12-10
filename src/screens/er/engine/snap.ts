// 吸着：近くの表・枠とそろえる／同じ間隔にする
import { H, ST, T, el, gX, rowCenter, rowIdx } from "./core";
import { W } from "./render";

// ---------- 吸着：近くの表・枠とそろえる／同じ間隔にする（⌥ を押している間は吸着しない） ----------
export const SNAP_PX = 8;
export const rectOf = (t?) => ({ x: t.x, y: t.y, w: W(t), h: H(t) });
export function snapBox(b?, others?, off?) {
  if (off || !others.length) return { dx: 0, dy: 0 };
  const th = SNAP_PX / ST.view.k;
  const pick = (cs?) => cs.filter((c) => Math.abs(c.d) <= th).sort((p, q) => Math.abs(p.d) - Math.abs(q.d) || p.pri - q.pri)[0];
  const cx = [], cy = [];
  const bx = [b.x, b.x + b.w / 2, b.x + b.w], by = [b.y, b.y + b.h / 2, b.y + b.h];
  for (const o of others) {
    const ox = [o.x, o.x + o.w / 2, o.x + o.w], oy = [o.y, o.y + o.h / 2, o.y + o.h];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      cx.push({ d: ox[j] - bx[i], pri: i === j ? 1 : 2 });
      cy.push({ d: oy[j] - by[i], pri: i === 0 && j === 0 ? 0 : i === j ? 1 : 2 }); // 上そろえを一番に
    }
  }
  // 等間隔：同じ行（列）にある物の間隔に合わせる／左右（上下）の真ん中に置く
  const spacing = (horiz?) => {
    const P = horiz ? ["x", "w", "y", "h"] : ["y", "h", "x", "w"];
    const [a, la, c, lc] = P;
    const line = others.filter((o) => o[c] < b[c] + b[lc] && o[c] + o[lc] > b[c]).sort((p, q) => p[a] - q[a]);
    const gaps = [];
    for (let i = 0; i + 1 < line.length; i++) { const g = line[i + 1][a] - (line[i][a] + line[i][la]); if (g > 0) gaps.push(g); }
    const before = line.filter((o) => o[a] + o[la] <= b[a] + th).sort((p, q) => q[a] + q[la] - (p[a] + p[la]))[0];
    const after = line.filter((o) => o[a] >= b[a] + b[la] - th).sort((p, q) => p[a] - q[a])[0];
    const out = [];
    if (before) for (const g of gaps) out.push({ d: before[a] + before[la] + g - b[a], pri: 3 });
    if (after) for (const g of gaps) out.push({ d: after[a] - g - b[la] - b[a], pri: 3 });
    if (before && after) out.push({ d: (before[a] + before[la] + after[a] - b[la]) / 2 - b[a], pri: 3 });
    return out;
  };
  const sx = pick(cx.concat(spacing(true))), sy = pick(cy.concat(spacing(false)));
  return { dx: sx ? sx.d : 0, dy: sy ? sy.d : 0 };
}
// 吸着した結果から、そろっている線と同じ間隔の印を作る
export function snapGuides(b?, others?) {
  const G = { lines: [], gaps: [] };
  const vx = new Map(), vy = new Map();
  const bx = [b.x, b.x + b.w / 2, b.x + b.w], by = [b.y, b.y + b.h / 2, b.y + b.h];
  for (const o of others) {
    const ox = [o.x, o.x + o.w / 2, o.x + o.w], oy = [o.y, o.y + o.h / 2, o.y + o.h];
    for (const X of bx) for (const Q of ox) if (Math.abs(X - Q) < 0.5) { const k = Math.round(Q), m = vx.get(k) || [Infinity, -Infinity]; vx.set(k, [Math.min(m[0], b.y, o.y), Math.max(m[1], b.y + b.h, o.y + o.h)]); }
    for (const Y of by) for (const Q of oy) if (Math.abs(Y - Q) < 0.5) { const k = Math.round(Q), m = vy.get(k) || [Infinity, -Infinity]; vy.set(k, [Math.min(m[0], b.x, o.x), Math.max(m[1], b.x + b.w, o.x + o.w)]); }
  }
  for (const [x, [y0, y1]] of vx) G.lines.push([x, y0, x, y1]);
  for (const [y, [x0, x1]] of vy) G.lines.push([x0, y, x1, y]);
  for (const horiz of [true, false]) {
    const [a, la, c, lc] = horiz ? ["x", "w", "y", "h"] : ["y", "h", "x", "w"];
    const line = others.filter((o) => o[c] < b[c] + b[lc] && o[c] + o[lc] > b[c]).concat([b]).sort((p, q) => p[a] - q[a]);
    const pairs = [];
    for (let i = 0; i + 1 < line.length; i++) { const p = line[i], q = line[i + 1], g = q[a] - (p[a] + p[la]); if (g > 0) pairs.push({ p, q, g, mine: p === b || q === b }); }
    const mine = pairs.filter((x) => x.mine);
    for (const m of mine) {
      const same = pairs.filter((x) => Math.abs(x.g - m.g) < 0.5);
      if (same.length < 2) continue;
      for (const x of same) {
        const lo = Math.max(x.p[c], x.q[c]), hi = Math.min(x.p[c] + x.p[lc], x.q[c] + x.q[lc]), mid = (lo + hi) / 2;
        const s0 = x.p[a] + x.p[la], s1 = x.q[a];
        G.gaps.push(horiz ? [s0, mid, s1, mid, Math.round(x.g)] : [mid, s0, mid, s1, Math.round(x.g)]);
      }
    }
  }
  return G;
}
export function renderOverlay() {
  gX.textContent = "";
  if (ST.act?.type === "box" && ST.act.now) { const [x0, y0] = ST.act.start, [x1, y1] = ST.act.now; el("rect", { class: "selbox", x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }, gX); } // 囲んで選ぶ
  if (ST.act?.guides) {
    const k = ST.view.k, G = ST.act.guides;
    for (const [x1, y1, x2, y2] of G.lines) el("line", { class: "guide", x1, y1, x2, y2 }, gX);
    for (const [x1, y1, x2, y2, g] of G.gaps) {
      el("line", { class: "guide gap", x1, y1, x2, y2 }, gX);
      const hz = y1 === y2, t = 5 / k;
      el("line", { class: "guide gap", x1: hz ? x1 : x1 - t, y1: hz ? y1 - t : y1, x2: hz ? x1 : x1 + t, y2: hz ? y1 + t : y1 }, gX);
      el("line", { class: "guide gap", x1: hz ? x2 : x2 - t, y1: hz ? y2 - t : y2, x2: hz ? x2 : x2 + t, y2: hz ? y2 + t : y2 }, gX);
      const tx = el("text", { class: "guide-t", x: (x1 + x2) / 2 + (hz ? 0 : 6 / k), y: (y1 + y2) / 2 + (hz ? -6 / k : 4 / k), "text-anchor": hz ? "middle" : "start", "font-size": 12 / k, "stroke-width": 4 / k }, gX);
      tx.textContent = g;
    }
  }
  if (ST.act?.type === "connect") {
    const A = T(ST.act.from.t); if (!A) return;
    const i = rowIdx(A, ST.act.from.r);
    const x = ST.act.from.side === "R" ? A.x + W(A) : A.x, y = rowCenter(A, i);
    el("path", { class: "tmp", d: `M${x},${y} L${ST.act.cur[0]},${ST.act.cur[1]}` }, gX);
  }
}
