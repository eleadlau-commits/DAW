// The arithmetic of Home's glass cylinder (no DOM), so it can be tested.

// How far apart panes stand (degrees) and how far the cylinder's axis is behind the front pane,
// for n panes of `width` with `gap` between them. A few panes make an arc; many make a ring.
export function arc(n, { width = 210, gap = 28, most = 30 } = {}) {
  const step = n > 0 ? Math.min(most, 360 / Math.max(n, 1)) : most;
  const radius = ((width + gap) / 2) / Math.tan(((step / 2) * Math.PI) / 180);
  return { step, radius: Math.round(radius) };
}

// A song's length on a log scale, 0..1: a 30-second sketch still shows, and a 10-minute epic
// doesn't swamp everything else.
export function logShare(seconds, most = 600) {
  if (!(seconds > 0)) return 0;
  return Math.min(1, Math.log1p(seconds) / Math.log1p(most));
}

// The pane in front for a turn position.
export const front = (pos, n) => (n ? Math.max(0, Math.min(n - 1, Math.round(pos))) : 0);

// How a pane looks for its distance d (in panes) from the front: 1 in front, fading behind.
export const clarity = (d) => Math.max(0, 1 - Math.abs(d) * 0.22);

// Keeps a turn position inside the panes, with a little give at the ends while dragging.
export function within(pos, n, give = 0) {
  if (!n) return 0;
  if (pos < 0) return -Math.min(give, (-pos) * 0.35);
  if (pos > n - 1) return n - 1 + Math.min(give, (pos - (n - 1)) * 0.35);
  return pos;
}
