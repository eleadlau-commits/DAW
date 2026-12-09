// The motion of Home's glass blinds, as plain arithmetic (no DOM), so it can be tested.
//
// The songs stand in a row like the slats of a vertical blind, all turned the same way. The row
// glides on a spring and the slats keep their angle while it moves (E, 2026-12-09: turning them
// made swiping slower and added nothing). Nothing moves at a constant speed and nothing stops dead.

// A song's length on a log scale, 0..1: a 30-second sketch still shows, and a 10-minute epic
// doesn't swamp everything else.
export function logShare(seconds, most = 600) {
  if (!(seconds > 0)) return 0;
  return Math.min(1, Math.log1p(seconds) / Math.log1p(most));
}

// The pane nearest the middle for a row position.
export const nearest = (pos, n) => (n ? Math.max(0, Math.min(n - 1, Math.round(pos))) : 0);

// Keeps a row position inside the panes, with a little give past the ends while dragging.
export function within(pos, n, give = 0) {
  if (!n) return 0;
  if (pos < 0) return -Math.min(give, (-pos) * 0.35);
  if (pos > n - 1) return n - 1 + Math.min(give, (pos - (n - 1)) * 0.35);
  return pos;
}

// One step of a damped spring toward `to`. stiffness k (1/s²), damping ratio z (1 = no overshoot).
export function spring(x, v, to, dt, k = 140, z = 0.92) {
  const c = 2 * Math.sqrt(k) * z;
  const a = k * (to - x) - c * v;
  const nv = v + a * dt;
  return { x: x + nv * dt, v: nv };
}

// Eases `x` toward `to` at `rate` per second, independent of frame rate.
export const ease = (x, to, rate, dt) => x + (to - x) * (1 - Math.exp(-rate * dt));

// Where a released row comes to rest: thrown a little in the direction it was moving, on a pane.
export const restFor = (pos, speed, n) => nearest(pos + speed * 0.22, n);

// The angle a slat is turned from facing you, for its swing (0..1) and how far it is pulled out.
export function slatAngle({ rest = 58, swing = 0, pulled = 0, open = 32, wide = 24 } = {}) {
  const a = rest - swing * wide;
  return a + (open - a) * pulled;
}

// How far a hovered pane slides out along its own face, as a CD comes out of a rack: a share of
// the pane's width (lift 0..1).
export const slideOut = (lift, width) => lift * width * 0.16;

// The scroll bar: where the thumb sits (0..1) for a row position, and back.
export const shareOf = (pos, n) => (n > 1 ? Math.max(0, Math.min(1, pos / (n - 1))) : 0);
export const posOf = (share, n) => (n > 1 ? Math.max(0, Math.min(1, share)) * (n - 1) : 0);

// The row parts around a pulled pane so it has room: panes after it slide right, before it left.
export function parting(i, at, pulled, width) {
  if (at == null || !pulled || i === at) return 0;
  return (i > at ? width * 0.62 : -width * 0.3) * pulled;
}

// The space between slats for a density 0 (airy) .. 1 (packed) and a pane width.
export const gapFor = (density, width) => Math.max(10, width * (0.42 - 0.35 * Math.max(0, Math.min(1, Number(density) || 0))));
