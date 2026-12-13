// Press and hold: the rules for organising Home with one gesture, with no DOM, so they can be tested.
//
// Holding a pane lifts it. Sliding along the row moves it one place for each step the finger
// travels; dropping it on the tray below puts it somewhere (an album, a collection, out of one, or
// the bin). Letting go without moving opens its menu. The Library's rows work the same way.

export const HOLD_MS = 420; // how long a finger rests before a pane lifts
export const SLOP = 8; // px a finger may wander and still count as resting

// How many places to move a lifted pane now: the finger has travelled dx px along the row, one
// place is `unit` px, and `used` places have been moved already. A place is taken a little before
// the finger has crossed a whole unit, so the row answers the hand.
export function stepsFor(dx, unit, used) {
  const want = Math.trunc(dx / Math.max(1, unit * 0.8));
  return want - used;
}

// What a lifted pane can be dropped on. p: the pane ({ type, room?, album?, collection? });
// albums, collections: every album and collection, newest first. Returns [{ kind, label, unit? }].
export function dropTargets(p, { albums = [], collections = [] } = {}, max = 4) {
  if (p?.type === 'song') {
    const here = p.album?.id ?? p.room?.album?.id ?? null;
    return [
      ...albums.filter((a) => a.id !== here).slice(0, max).map((a) => ({ kind: 'album', label: a.title, unit: a })),
      { kind: 'new-album', label: 'New album' },
      ...(here ? [{ kind: 'out-album', label: 'Out of album' }] : []),
      { kind: 'delete', label: 'Delete' },
    ];
  }
  if (p?.type === 'album') {
    const here = p.collection?.id ?? null;
    return [
      ...collections.filter((c) => c.id !== here).slice(0, max).map((c) => ({ kind: 'collection', label: c.title, unit: c })),
      { kind: 'new-collection', label: 'New collection' },
      ...(here ? [{ kind: 'out-collection', label: 'Out of collection' }] : []),
    ];
  }
  return [];
}

// In the Library: can what is dragged (a song or an album) be dropped on this row?
// onto: { kind: 'album' | 'collection' | 'song' | 'root', inAlbum?, inCollection? }.
export function canDrop(dragged, onto) {
  if (!dragged || !onto) return false;
  if (dragged.kind === 'song') {
    if (onto.kind === 'album') return onto.id !== dragged.album;
    if (onto.kind === 'song') return !!onto.album && onto.album !== dragged.album; // a song in an album stands for its album
    if (onto.kind === 'root') return !!dragged.album;
    return false;
  }
  if (dragged.kind === 'album') {
    if (onto.kind === 'collection') return onto.id !== dragged.collection;
    if (onto.kind === 'root') return !!dragged.collection;
  }
  return false;
}

// Which songs a selection in the Library stands for: ticked songs, plus every song of a ticked
// album, each once, in Home's order. order: song ids in Home's order.
export function picked(order, songs, albums = new Map()) {
  const out = new Set(songs);
  for (const ids of albums.values()) for (const id of ids) out.add(id);
  return order.filter((id) => out.has(id));
}
