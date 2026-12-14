// Where things are on a room's canvas. No screen code: the ruler, recording strips and anchors as
// plain geometry, so moving, turning and anchoring can be tested.
//
// The ruler is a line from (x, y) at `angle` degrees; song time t sits t·pps along it. "Below"
// the ruler is its normal, (−sin, cos): recording lanes run there, LANE apart. A strip is a
// rectangle with an origin (its top-left), an angle and a width (seconds·pps) and height STRIP_H.
// An anchor is a point on the ruler or on a strip; the box hung on it sits at (dx, dy) in that
// thing's own turned frame, so it travels and turns with it.

export const LANE = 64;
export const LANE_TOP = 40;
export const STRIP_H = 48;
export const MIN_STRIP_SECONDS = 3;
export const LANES = 7; // lanes under the ruler a strip can snap into

const rad = (deg) => (deg * Math.PI) / 180;
export const axes = (angle) => { const a = rad(angle); return { u: { x: Math.cos(a), y: Math.sin(a) }, n: { x: -Math.sin(a), y: Math.cos(a) } }; };
export const rotate = (v, angle) => { const { u, n } = axes(angle); return { x: v.x * u.x + v.y * n.x, y: v.x * u.y + v.y * n.y }; };
export const unrotate = (v, angle) => { const { u, n } = axes(angle); return { x: v.x * u.x + v.y * u.y, y: v.x * n.x + v.y * n.y }; };

// A point along a line (origin, angle) at distance `along`, and `across` to its normal side.
export function onLine(origin, angle, along, across = 0) {
  const { u, n } = axes(angle);
  return { x: origin.x + u.x * along + n.x * across, y: origin.y + u.y * along + n.y * across };
}

// The other way: how far along and across a line a point is.
export function project(origin, angle, p) {
  const v = unrotate({ x: p.x - origin.x, y: p.y - origin.y }, angle);
  return { along: v.x, across: v.y };
}

export const rulerPoint = (ruler, t, across = 0) => onLine(ruler, ruler.angle, t * ruler.pps, across);
export const rulerTime = (ruler, p) => { const q = project(ruler, ruler.angle, p); return { t: q.along / ruler.pps, across: q.across }; };
export const laneOffset = (lane) => LANE_TOP + lane * LANE;

// A recording strip's frame: { origin, angle, width, height, pps, onRuler }.
export function stripFrame(ruler, rec) {
  const seconds = Math.max(MIN_STRIP_SECONDS, rec.seconds || 0);
  if (rec.at != null) {
    return { origin: rulerPoint(ruler, rec.at, laneOffset(rec.lane || 0)), angle: ruler.angle, width: seconds * ruler.pps, height: STRIP_H, pps: ruler.pps, onRuler: true };
  }
  return { origin: { x: rec.x, y: rec.y }, angle: rec.angle || 0, width: seconds * ruler.pps, height: STRIP_H, pps: ruler.pps, onRuler: false };
}

// The point on a strip for time t inside the recording (on its top edge's middle line).
export const stripPoint = (frame, t, across = frame.height / 2) => onLine(frame.origin, frame.angle, t * frame.pps, across);

// Where an anchor point is, and the frame angle a hung box turns with. null if it can't be found.
export function anchorPlace(ruler, item, recById) {
  const a = item.anchor;
  if (!a) return null;
  // A level anchor keeps the box upright instead of turning it with what it hangs on.
  if (a.to === 'ruler') return { point: rulerPoint(ruler, a.t), angle: a.level ? 0 : ruler.angle };
  const rec = recById(a.to);
  if (!rec) return null;
  const f = stripFrame(ruler, rec);
  return { point: stripPoint(f, Math.min(a.t, Math.max(MIN_STRIP_SECONDS, rec.seconds || 0)), 0), angle: a.level ? 0 : f.angle };
}

// Where a hung box's thread leaves it: the middle of whichever edge (top or bottom) faces the
// point it hangs on, so the thread never runs through the box. → { x, y, top }
export function pinEnd(pos, w, h, point) {
  const top = project(pos, pos.angle || 0, point).across < h / 2;
  return { ...onLine(pos, pos.angle || 0, w / 2, top ? 0 : h), top };
}

// A box's top-left on the canvas: hung (anchor point + its offset turned with the frame) or free.
export function boxPlace(ruler, item, recById) {
  const at = anchorPlace(ruler, item, recById);
  if (!at) return { x: item.x, y: item.y, angle: item.angle || 0, anchor: null };
  const off = rotate({ x: item.anchor.dx, y: item.anchor.dy }, at.angle);
  return { x: at.point.x + off.x, y: at.point.y + off.y, angle: at.angle + (item.angle || 0), anchor: at.point };
}

// The offset to store when a hung box is dragged to canvas point p (its top-left).
export function offsetFor(at, p) {
  const v = unrotate({ x: p.x - at.point.x, y: p.y - at.point.y }, at.angle);
  return { dx: Math.round(v.x), dy: Math.round(v.y) };
}

// What an anchor pin let go at p would hang on: the nearest strip within reach (inside its
// length), else the ruler within reach, else nothing. → { to, t } | null
export function anchorTarget(ruler, recs, p, reach = 28) {
  let best = null;
  for (const rec of recs) {
    const f = stripFrame(ruler, rec);
    const q = project(f.origin, f.angle, p);
    if (q.along < -4 || q.along > f.width + 4) continue;
    const d = Math.abs(q.across - f.height / 2);
    if (d <= f.height / 2 + reach / 2 && (!best || d < best.d)) best = { to: rec.id, t: clampT(q.along / f.pps, rec.seconds), d };
  }
  if (best) return { to: best.to, t: round(best.t) };
  const r = rulerTime(ruler, p);
  if (Math.abs(r.across) <= reach && r.t >= -0.5 && r.t <= ruler.seconds + 0.5) return { to: 'ruler', t: round(Math.max(0, Math.min(ruler.seconds, r.t))) };
  return null;
}

const clampT = (t, seconds) => Math.max(0, Math.min(Math.max(seconds || 0, MIN_STRIP_SECONDS), t));
const round = (t) => Math.round(t * 100) / 100;

// Where a strip dropped with its origin at p lands: on the ruler (time, lane) when its top edge is
// near a lane and its start inside the ruler, otherwise free on the canvas.
export function stripDrop(ruler, p, angle, freeAngle = angle) {
  const q = rulerTime(ruler, p);
  const sameAngle = Math.abs(((angle - ruler.angle + 540) % 360) - 180) < 1;
  const lane = Math.round((q.across - LANE_TOP) / LANE);
  if (sameAngle && lane >= 0 && lane < LANES && q.t > -2 && q.t < ruler.seconds && Math.abs(q.across - laneOffset(lane)) < LANE * 0.75) {
    return { at: round(Math.max(0, q.t)), lane };
  }
  return { at: null, x: Math.round(p.x), y: Math.round(p.y), angle: freeAngle };
}

// Snapping an angle for the rotate tool: to 15° steps unless free; 0 ± 360 folded into [-180, 180).
export function snapAngle(angle, step = 15, free = false) {
  const a = ((angle % 360) + 540) % 360 - 180;
  if (free || !step) return Math.round(a * 10) / 10;
  const s = Math.round(a / step) * step;
  return s === 180 ? -180 : s;
}

// The angle from a centre to a point, in degrees.
export const angleTo = (c, p) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI;

// Nice tick spacing (seconds) for a ruler shown at `pps` pixels per second.
export function tickStep(pps) {
  for (const s of [1, 2, 5, 10, 15, 30, 60, 120]) if (s * pps >= 36) return s;
  return 300;
}
