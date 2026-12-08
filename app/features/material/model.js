// The rules of Briktion's core, with no screen code, so they can be tested on their own.
//
// A world is { rooms: [], items: [], links: [] }:
//   room  { id, title, method, sections: [{ id, name }], created, updated }
//   item  { id, room, kind, text, media?, mime?, seconds?, section, order, x?, y?, created, updated }
//         kind: words | lyrics | memo | picture (methods may add more). section: a section id, or
//         null while the item is loose (in the web, not yet in the song). x, y: its place in the web.
//   link  { id, room, from, to, kind }   kind 'grew': `to` grew out of `from` (lineage).
//
// Principles (from the core design): material outlives method (changing a room's method never
// loses an item); history is first-class (lineage links survive edits); the method is data;
// guide, don't gate; layout is only a view of the same items.

export const KINDS = {
  words: { label: 'Words', one: 'note' },
  lyrics: { label: 'Lyrics', one: 'lyric' },
  memo: { label: 'Voice memo', one: 'memo' },
  picture: { label: 'Picture', one: 'picture' },
};

export const emptyWorld = () => ({ rooms: [], items: [], links: [] });

let counter = 0;
export function newId(prefix, now = Date.now()) {
  counter = (counter + 1) % 1296;
  const rand = Math.floor(Math.random() * 46656).toString(36).padStart(3, '0');
  return `${prefix}-${now.toString(36)}${counter.toString(36).padStart(2, '0')}${rand}`;
}

// ---- Rooms ----

export function makeRoom(world, { title, method, sections = [] }, now = Date.now()) {
  const room = {
    id: newId('r', now),
    title: tidy(title) || 'Untitled song',
    method: method || 'seed-to-song',
    sections: sections.map((name) => ({ id: newId('s', now), name })),
    created: now,
    updated: now,
  };
  world.rooms.push(room);
  return room;
}

export const roomOf = (world, id) => world.rooms.find((r) => r.id === id) || null;
export const itemsIn = (world, roomId) => world.items.filter((i) => i.room === roomId);
export const linksIn = (world, roomId) => world.links.filter((l) => l.room === roomId);

export function touch(world, roomId, now = Date.now()) {
  const room = roomOf(world, roomId);
  if (room) room.updated = now;
}

// Removes a room with everything in it. Returns the media ids it held, so their files can go too.
export function removeRoom(world, roomId) {
  const media = itemsIn(world, roomId).map((i) => i.media).filter(Boolean);
  world.rooms = world.rooms.filter((r) => r.id !== roomId);
  world.items = world.items.filter((i) => i.room !== roomId);
  world.links = world.links.filter((l) => l.room !== roomId);
  return media;
}

// ---- Items ----

export function makeItem(world, roomId, fields, now = Date.now()) {
  const item = {
    id: newId('i', now),
    room: roomId,
    kind: fields.kind || 'words',
    text: fields.text || '',
    section: fields.section ?? null,
    order: 0,
    created: now,
    updated: now,
  };
  for (const key of ['media', 'mime', 'seconds', 'x', 'y']) if (fields[key] != null) item[key] = fields[key];
  item.order = nextOrder(world, roomId, item.section);
  world.items.push(item);
  touch(world, roomId, now);
  return item;
}

export const itemOf = (world, id) => world.items.find((i) => i.id === id) || null;

export function updateItem(world, id, changes, now = Date.now()) {
  const item = itemOf(world, id);
  if (!item) return null;
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'id' || key === 'room') continue;
    if (value === undefined) delete item[key];
    else item[key] = value;
  }
  item.updated = now;
  touch(world, item.room, now);
  return item;
}

// Removes an item. Lineage passes through it: what grew from it now grew from what it grew from,
// so history isn't cut in two. Returns the media id it held, if any.
export function removeItem(world, id, now = Date.now()) {
  const item = itemOf(world, id);
  if (!item) return null;
  const parents = world.links.filter((l) => l.kind === 'grew' && l.to === id).map((l) => l.from);
  const children = world.links.filter((l) => l.kind === 'grew' && l.from === id).map((l) => l.to);
  world.links = world.links.filter((l) => l.from !== id && l.to !== id);
  for (const p of parents) for (const c of children) link(world, item.room, p, c, 'grew');
  world.items = world.items.filter((i) => i.id !== id);
  touch(world, item.room, now);
  return item.media || null;
}

// ---- Lineage ----

export function link(world, roomId, from, to, kind = 'grew') {
  if (from === to) return null;
  if (world.links.some((l) => l.from === from && l.to === to && l.kind === kind)) return null;
  if (kind === 'grew' && ancestors(world, from).has(to)) return null; // no loops in history
  const row = { id: newId('l'), room: roomId, from, to, kind };
  world.links.push(row);
  return row;
}

export const parentsOf = (world, id) => world.links.filter((l) => l.kind === 'grew' && l.to === id).map((l) => l.from);
export const childrenOf = (world, id) => world.links.filter((l) => l.kind === 'grew' && l.from === id).map((l) => l.to);

export function ancestors(world, id) {
  const seen = new Set();
  const stack = [id];
  while (stack.length) {
    for (const p of parentsOf(world, stack.pop())) if (!seen.has(p)) { seen.add(p); stack.push(p); }
  }
  return seen;
}

// A new item grown out of another: it keeps the link, lands beside it in the web and in the same
// section of the song, right after it.
export function grow(world, fromId, fields, now = Date.now()) {
  const from = itemOf(world, fromId);
  if (!from) return null;
  const item = makeItem(world, from.room, {
    section: from.section,
    x: from.x != null ? from.x + 36 : undefined,
    y: from.y != null ? from.y + 120 : undefined,
    ...fields,
  }, now);
  if (from.section != null && item.section === from.section) place(world, item.id, from.section, from.order + 1);
  link(world, from.room, from.id, item.id, 'grew');
  return item;
}

// ---- Sections (the song's structure) ----

export function addSection(world, roomId, name, at = null) {
  const room = roomOf(world, roomId);
  if (!room) return null;
  const section = { id: newId('s'), name: tidy(name) || 'Section' };
  const index = at == null ? room.sections.length : Math.max(0, Math.min(at, room.sections.length));
  room.sections.splice(index, 0, section);
  touch(world, roomId);
  return section;
}

export function renameSection(world, roomId, sectionId, name) {
  const s = roomOf(world, roomId)?.sections.find((x) => x.id === sectionId);
  if (s) { s.name = tidy(name) || s.name; touch(world, roomId); }
  return s || null;
}

export function moveSection(world, roomId, sectionId, by) {
  const room = roomOf(world, roomId);
  if (!room) return false;
  const i = room.sections.findIndex((s) => s.id === sectionId);
  const j = i + by;
  if (i < 0 || j < 0 || j >= room.sections.length) return false;
  [room.sections[i], room.sections[j]] = [room.sections[j], room.sections[i]];
  touch(world, roomId);
  return true;
}

// Removing a section never removes material: its items go back to the web, loose.
export function removeSection(world, roomId, sectionId) {
  const room = roomOf(world, roomId);
  if (!room) return false;
  room.sections = room.sections.filter((s) => s.id !== sectionId);
  for (const item of itemsIn(world, roomId)) if (item.section === sectionId) item.section = null;
  renumber(world, roomId, null);
  touch(world, roomId);
  return true;
}

// The items of one section (or the loose ones, for null), in song order.
export function inSection(world, roomId, sectionId) {
  return itemsIn(world, roomId).filter((i) => (i.section ?? null) === sectionId).sort((a, b) => a.order - b.order || a.created - b.created);
}

function nextOrder(world, roomId, sectionId) {
  const list = inSection(world, roomId, sectionId);
  return list.length ? list[list.length - 1].order + 1 : 0;
}

function renumber(world, roomId, sectionId) {
  inSection(world, roomId, sectionId).forEach((item, i) => { item.order = i; });
}

// Puts an item into a section (null: back to the web) at a position in its order.
export function place(world, itemId, sectionId, index = null, now = Date.now()) {
  const item = itemOf(world, itemId);
  if (!item) return null;
  const from = item.section ?? null;
  const list = inSection(world, item.room, sectionId).filter((i) => i.id !== itemId);
  const at = index == null ? list.length : Math.max(0, Math.min(index, list.length));
  list.splice(at, 0, item);
  item.section = sectionId;
  if (sectionId != null) delete item.binned; // placing something takes it out of the bin
  list.forEach((x, i) => { x.order = i; });
  if (from !== sectionId) renumber(world, item.room, from);
  item.updated = now;
  touch(world, item.room, now);
  return item;
}

// ---- Fates: what each piece of material is to the song ----
//
//   song     placed in one of the song's sections
//   feeding  not in the song itself, but something that grew from it is (its roots live on)
//   loose    undecided: no fate yet
//   bin      decided against. Kept, faded, and can always come back (material outlives method)

export const FATES = ['song', 'feeding', 'loose', 'bin'];

// Map(itemId → { fate, host }): host is, for feeding material, the nearest placed item it fed.
export function fates(world, roomId) {
  const room = roomOf(world, roomId);
  const ids = new Set((room?.sections || []).map((s) => s.id));
  const items = itemsIn(world, roomId);
  const byId = new Map(items.map((i) => [i.id, i]));
  const placed = (i) => !i.binned && i.section != null && ids.has(i.section);
  const out = new Map();
  for (const item of items) {
    if (item.binned) { out.set(item.id, { fate: 'bin', host: null }); continue; }
    if (placed(item)) { out.set(item.id, { fate: 'song', host: null }); continue; }
    // Breadth first down the lineage: the nearest descendant that made it into the song.
    let host = null;
    const seen = new Set([item.id]);
    let level = childrenOf(world, item.id);
    while (level.length && !host) {
      const next = [];
      for (const id of level) {
        if (seen.has(id)) continue;
        seen.add(id);
        const c = byId.get(id);
        if (c && placed(c)) { host = id; break; }
        next.push(...childrenOf(world, id));
      }
      level = next;
    }
    out.set(item.id, { fate: host ? 'feeding' : 'loose', host });
  }
  return out;
}

// Into the bin (out of its section) or back out of it (loose again).
export function bin(world, itemId, binned = true, now = Date.now()) {
  const item = itemOf(world, itemId);
  if (!item) return null;
  const from = item.section ?? null;
  if (binned) { item.binned = true; item.section = null; } else delete item.binned;
  renumber(world, item.room, from);
  if (binned || from == null) item.order = nextOrder(world, item.room, null);
  item.updated = now;
  touch(world, item.room, now);
  return item;
}

// ---- Progress: how far the mess has unfolded into a song ----

export function progress(world, roomId) {
  const items = itemsIn(world, roomId);
  const f = fates(world, roomId);
  const by = { song: 0, feeding: 0, loose: 0, bin: 0 };
  for (const { fate } of f.values()) by[fate]++;
  const counts = Object.fromEntries(Object.keys(KINDS).map((k) => [k, 0]));
  for (const i of items) counts[i.kind] = (counts[i.kind] || 0) + 1;
  // Decided = in the song, feeding it, or binned. The song is "unfolded" when nothing is undecided.
  const decided = by.song + by.feeding + by.bin;
  return { total: items.length, placed: by.song, fates: by, decided, share: items.length ? decided / items.length : 0, counts };
}

// ---- Helpers ----

export function tidy(text, most = 120) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
}

// The first words of an item, for a card or a list.
export function headline(item, most = 60) {
  const first = String(item.text || '').split('\n').find((l) => l.trim()) || '';
  if (first) return first.length > most ? `${first.slice(0, most - 1).trimEnd()}…` : first.trim();
  return { memo: 'Voice memo', picture: 'Picture', lyrics: 'Lyrics', words: 'Words' }[item.kind] || 'Item';
}

export function seconds(n) {
  if (!Number.isFinite(n)) return '';
  const s = Math.max(0, Math.round(n));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// A world as read from storage: anything malformed is mended rather than refused.
export function mend(raw) {
  const w = emptyWorld();
  if (!raw || typeof raw !== 'object') return w;
  w.rooms = (Array.isArray(raw.rooms) ? raw.rooms : []).filter((r) => r && r.id).map((r) => ({
    ...r, title: tidy(r.title) || 'Untitled song', sections: Array.isArray(r.sections) ? r.sections.filter((s) => s && s.id) : [],
  }));
  const rooms = new Set(w.rooms.map((r) => r.id));
  w.items = (Array.isArray(raw.items) ? raw.items : []).filter((i) => i && i.id && rooms.has(i.room));
  const items = new Set(w.items.map((i) => i.id));
  w.links = (Array.isArray(raw.links) ? raw.links : []).filter((l) => l && items.has(l.from) && items.has(l.to));
  return w;
}
