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

// The draft's play-line on a pane's edge: how far down it runs, as a share of the pane's height.
// It starts 20% down; its length follows the draft's own length on a log scale from 10 seconds to 10 minutes,
// which spreads out the 1 to 6 minutes most songs last, while a short sketch still shows.
export const LINE_TOP = 0.2;
export function lineLength(seconds) {
  const share = seconds > 0 ? Math.max(0, Math.min(1, Math.log(Math.max(10, seconds) / 10) / Math.log(60))) : 0;
  return 0.06 + share * 0.68; // so the longest ends at 94%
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
// Turned to the left (E, 2026-12-09): the left edge, with the title and the draft, is nearest you.
export function slatAngle({ rest = 58, swing = 0, pulled = 0, open = 20, wide = 24 } = {}) {
  const a = rest - swing * wide;
  return a + (open - a) * pulled;
}

// How far a hovered pane slides out along its own face, as a CD comes out of a rack: a share of
// the pane's width (lift 0..1). Negative: toward its near (left) edge, out from under its neighbour.
export const slideOut = (lift, width) => -lift * width * 0.14;

// The row runs along an arc: a pane `x` along the row from the middle sits at (x, z), bending away
// from you toward the sides. Past the steepest part it carries straight on, so far panes never
// swing back round.
export function arc(x, radius) {
  const most = 1.35;
  const t = x / radius;
  const c = Math.max(-most, Math.min(most, t));
  const rest = (t - c) * radius; // beyond the bend: along the tangent
  return {
    x: radius * Math.sin(c) + rest * Math.cos(c),
    z: -radius * (1 - Math.cos(c)) - Math.abs(rest) * Math.sin(Math.abs(c)),
  };
}

// 0..1 between edges a and b, smoothly.
export const smooth = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// Pulling a pane, as a hand takes a CD from the rack: first it slides out along its own face,
// leftward, from under its right-hand neighbour and over the panes before it; then it turns toward
// you and settles in the middle. For pull 0..1: `along` (share of the pane's width, along its
// face), `turn` (0..1 of the turn), `move` (0..1 of the way to the middle).
export function pullPath(pull) {
  const out = smooth(0, 0.55, pull);
  const turn = smooth(0.25, 1, pull);
  return { along: -0.5 * out * (1 - turn), turn, move: smooth(0.15, 1, pull) };
}

// The scroll bar: where the thumb sits (0..1) for a row position, and back.
export const shareOf = (pos, n) => (n > 1 ? Math.max(0, Math.min(1, pos / (n - 1))) : 0);
export const posOf = (share, n) => (n > 1 ? Math.max(0, Math.min(1, share)) * (n - 1) : 0);

// The row parts around a pulled pane: panes after it slide right so it comes out from under them;
// panes before it step left once it has passed over them, so no title sits under its glass.
export function parting(i, at, pulled, width) {
  if (at == null || !pulled || i === at) return 0;
  return (i > at ? width * 0.55 : -width * 0.3) * pulled;
}

// Depth of field (E, 2026-12-13: "blur near the back"): how soft what is written on a pane `d`
// places from the front is drawn, so it stops competing with the names (which always stay sharp).
// The front pane and a pulled one stay sharp. Blur is in quarter-pixel steps and capped at 2.25px, so a pane's filter changes only
// a few times as the row glides past, and a small blur on an already composited layer stays cheap.
export const FOG_MOST = 0.92;
export function depthOf(d, pull = 0) {
  const far = Math.min(1, Math.max(0, Math.abs(d) - 0.35) / 3) * (1 - pull);
  // Fog (E, 2026-12-13: "fade into opaqueness near the back, so we don't see every panel"): the
  // glass turns milky with distance, up to nearly solid, hiding the panes stacked behind it. It is
  // the opacity of one layer on the pane, in steps of .04, so it is composited, never repainted.
  const fog = Math.round(Math.min(FOG_MOST, far * 1.5) * 25) / 25;
  if (far < 0.05) return { blur: 0, sat: 1, fog };
  const blur = Math.round(far * 9) / 4; // 0.25 .. 2.25, the colour fading in the same steps
  return { blur, sat: Math.round((1 - (blur / 2.25) * 0.4) * 100) / 100, fog };
}
export const filterOf = ({ blur, sat }) => (blur > 0 ? `blur(${blur}px) saturate(${sat})` : '');

// The space between slats for a density 0 (airy) .. 1 (packed) and a pane width.
export const gapFor = (density, width) => Math.max(10, width * (0.42 - 0.35 * Math.max(0, Math.min(1, Number(density) || 0))));
