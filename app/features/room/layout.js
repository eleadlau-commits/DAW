// Where every card sits, in the two shapes a room can take, and every shape in between.
// No screen code here: positions in, positions out, so the morph can be tested.
//
//   web  : the mess. Each item where it was dropped or dragged (x, y), tilted a little.
//   song : the structure. Sections as bands from top to bottom, their items in song order,
//          and what isn't placed yet in a last band.
//   mix  : both at once, t from 0 (web) to 1 (song). The room draws mix(web, song, ease(t)).

export const HEIGHTS = { words: 96, lyrics: 132, memo: 80, picture: 164 };
export const PAD = 16;
export const GAP = 12;
export const HEAD = 44;
export const ADD = 52;

export function cardSize(kind, narrow = false) {
  const w = narrow ? 152 : 208;
  const h = Math.round((HEIGHTS[kind] || 96) * (narrow ? 0.92 : 1));
  return { w, h };
}

// A steady number from an id, so a card's tilt and first place don't jump between redraws.
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

// A place for an item that has none yet: on a loose spiral around the middle of the web.
export function spot(id, index, W) {
  const a = index * 2.399963 + hash(id) * 0.8; // golden angle
  const r = 60 + 46 * Math.sqrt(index);
  return { x: Math.max(PAD, W / 2 - 100 + Math.cos(a) * r * 1.4), y: Math.max(PAD, 200 + Math.sin(a) * r) };
}

export function webLayout(items, { W, H = 0, narrow = false }) {
  const pos = new Map();
  let right = W;
  let bottom = H;
  items.forEach((item, i) => {
    const { w, h } = cardSize(item.kind, narrow);
    const p = item.x != null && item.y != null ? { x: item.x, y: item.y } : spot(item.id, i, W);
    const tilt = (hash(item.id) - 0.5) * 7;
    pos.set(item.id, { x: p.x, y: p.y, w, h, tilt });
    right = Math.max(right, p.x + w + PAD * 2);
    bottom = Math.max(bottom, p.y + h + PAD * 2);
  });
  return { pos, bands: [], width: right, height: bottom };
}

// sections: [{ id, name }]; bySection: Map(sectionId → items in order); loose: undecided items.
// feeding: [[itemId, hostId]]: material that isn't in the song but fed something that is; it
// tucks in behind that card, peeking out above it like roots. binned: items in the bin.
export function songLayout(sections, bySection, loose, { W, narrow = false, feeding = [], binned = [] }) {
  const pos = new Map();
  const bands = [];
  const cw = cardSize('words', narrow).w;
  const cols = Math.max(1, Math.floor((W - PAD * 2 + GAP) / (cw + GAP)));
  let y = PAD;
  const lay = (id, name, items, kind) => {
    const top = y;
    let rowTop = top + HEAD;
    let rowH = 0;
    items.forEach((item, i) => {
      const col = i % cols;
      if (col === 0 && i > 0) { rowTop += rowH + GAP; rowH = 0; }
      const { w, h } = cardSize(item.kind, narrow);
      pos.set(item.id, { x: PAD + PAD / 2 + col * (cw + GAP), y: rowTop, w, h, tilt: 0 });
      rowH = Math.max(rowH, h);
    });
    const height = HEAD + (items.length ? rowH + (rowTop - top - HEAD) : 52) + PAD;
    bands.push({ id, name, kind, x: PAD / 2, y: top, w: W - PAD, h: height, count: items.length });
    y = top + height + GAP;
  };
  for (const s of sections) lay(s.id, s.name, bySection.get(s.id) || [], 'section');
  const addY = y; // room for the "Add a section" button, between the song and the loose band
  y += ADD;
  lay(null, 'Not in the song yet', loose, 'loose');
  if (binned.length) lay('bin', 'Bin', binned, 'bin');
  const stacks = new Map();
  for (const [id, host] of feeding) {
    const h = pos.get(host);
    if (!h) continue;
    const k = Math.min(3, (stacks.get(host) || 0) + 1);
    stacks.set(host, k);
    pos.set(id, { x: h.x + 9 * k, y: h.y - 7 * k, w: h.w, h: h.h, tilt: -1.5 * k, behind: true });
  }
  return { pos, bands, addY, width: W, height: y + PAD };
}

export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

export function mix(web, song, t) {
  const pos = new Map();
  for (const [id, a] of web.pos) {
    const b = song.pos.get(id) || a;
    pos.set(id, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), tilt: lerp(a.tilt, b.tilt, t) });
  }
  return { pos, width: lerp(web.width, song.width, t), height: lerp(web.height, song.height, t) };
}

// Where a card let go at (x, y) lands in the song: { section, index }, or null outside every band.
// `section` is null for the "not in the song yet" band.
export function dropTarget(song, bySection, loose, x, y, dragged) {
  const band = song.bands.find((b) => y >= b.y && y <= b.y + b.h);
  if (!band) return null;
  if (band.kind === 'bin') return { section: null, index: 0, bin: true };
  const list = (band.kind === 'loose' ? loose : bySection.get(band.id) || []).filter((i) => i.id !== dragged);
  let index = 0;
  for (const item of list) {
    const p = song.pos.get(item.id);
    if (!p) continue;
    const cy = p.y + p.h / 2;
    const before = cy < y - p.h / 2 || (Math.abs(cy - y) <= p.h / 2 && p.x + p.w / 2 < x);
    if (before) index++;
  }
  return { section: band.kind === 'loose' ? null : band.id, index, bin: false };
}
