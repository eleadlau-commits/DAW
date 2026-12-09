// A room's canvas in miniature, for its pane on Home: the time scale with its sections, the
// recording strips, the lyric and note boxes and the pictures, where they really are and at their
// real angles, drawn as quiet lines and fills. Binned items are left out. Plain geometry and SVG,
// so Home can show a room's canvas without opening it (the room service hands it over).

import { rulerPoint, stripFrame, boxPlace, onLine } from './geometry.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v)); return n; };

// The four corners of a turned rectangle (origin = top-left).
function corners(origin, angle, w, h) {
  return [onLine(origin, angle, 0, 0), onLine(origin, angle, w, 0), onLine(origin, angle, w, h), onLine(origin, angle, 0, h)];
}
const poly = (pts) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

// Rough height of a text box, from its lines and size (the same box model as the room's).
export function boxHeight(item) {
  const size = item.size || (item.kind === 'lyrics' ? 16 : 14);
  const w = item.w || (item.kind === 'lyrics' ? 260 : 220);
  const text = item.text || '';
  const lines = String(text).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((l.length * size * 0.5) / Math.max(60, w - 24))), 0);
  return Math.max(36, lines * size * 1.35 + 22);
}

// Shapes in canvas coordinates: { kind, pts, line? } plus their bounds.
export function shapes(room, items) {
  const ruler = room.ruler;
  const live = items.filter((i) => !i.binned);
  const byId = new Map(live.map((i) => [i.id, i]));
  const out = [];
  if (room.kind !== 'unsorted' && ruler) {
    const a = rulerPoint(ruler, 0); const b = rulerPoint(ruler, ruler.seconds);
    out.push({ kind: 'ruler', pts: [a, b] });
    for (const k of room.markers || []) out.push({ kind: 'mark', pts: [rulerPoint(ruler, k.t, -10), rulerPoint(ruler, k.t, 10)] });
  }
  for (const it of live) {
    if (it.kind === 'memo') {
      const f = stripFrame(ruler || { x: 0, y: 0, angle: 0, pps: 14 }, it);
      out.push({ kind: 'strip', pts: corners(f.origin, f.angle, f.width, f.height) });
    } else if (it.kind === 'picture') {
      const p = boxPlace(ruler, it, (id) => byId.get(id));
      const w = it.w || 220;
      out.push({ kind: 'picture', pts: corners(p, p.angle, w, w * (it.ratio || 0.75)) });
    } else {
      const p = boxPlace(ruler, it, (id) => byId.get(id));
      out.push({ kind: it.kind === 'lyrics' ? 'lyrics' : 'note', pts: corners(p, p.angle, it.w || (it.kind === 'lyrics' ? 260 : 220), boxHeight(it)), color: it.color || null });
    }
  }
  return out;
}

export function bounds(list) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const s of list) for (const p of s.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

// The miniature as an <svg>, fitted to its box keeping the canvas's proportions. null when the
// room has nothing on it yet.
export function miniature(room, items) {
  if (!items.some((i) => !i.binned)) return null; // a bare time scale says nothing yet
  const list = shapes(room, items);
  const b = bounds(list);
  if (!b) return null;
  const pad = Math.max(b.w, b.h) * 0.06 + 20;
  const svg = svgEl('svg', { class: 'rp-mini', viewBox: `${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}`, preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true' });
  for (const s of list) {
    if (s.kind === 'ruler' || s.kind === 'mark') svg.append(svgEl('line', { class: `m-${s.kind}`, x1: s.pts[0].x, y1: s.pts[0].y, x2: s.pts[1].x, y2: s.pts[1].y, 'vector-effect': 'non-scaling-stroke' }));
    else svg.append(svgEl('polygon', { class: `m-${s.kind}`, points: poly(s.pts), 'vector-effect': 'non-scaling-stroke', style: s.color ? `--kc:${s.color}` : null }));
  }
  return svg;
}
