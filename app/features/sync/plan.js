// The rules of syncing, with no Firebase in them, so they can be tested.
//
// A room in Firestore is rooms/{roomId} (the room, plus members and owner), with items/{id},
// links/{id}, comments/{id} and media/{id} (+ media/{id}/parts/{n}) under it. Each device keeps the last state it
// saw on the server, and:
//   merge: the server's state into this device's, newest `updated` winning for each item;
//          something this device knows was on the server but is gone there was deleted by the
//          other person, and goes here too; something never on the server is new here, and stays.
//   diff : what this device must write so the server matches it.

export const KINDS = ['items', 'links', 'comments'];
export const CHUNK = 900_000; // bytes per Firestore document holding part of a file (limit 1 MiB)

const clean = (x) => JSON.parse(JSON.stringify(x ?? null));
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Reads a pasted firebaseConfig: JSON, or the JavaScript object Firebase's console shows.
export function readConfig(text) {
  const src = String(text || '');
  const config = {};
  for (const key of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId']) {
    const m = src.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`));
    if (m) config[key] = m[1].trim();
  }
  if (!config.apiKey || !config.projectId || !config.appId) return null;
  if (!config.authDomain) config.authDomain = `${config.projectId}.firebaseapp.com`;
  return config;
}

// The room's own fields as stored in rooms/{id}.
export function roomDoc(room) {
  const { id, ...rest } = clean(room);
  return rest;
}

// local: { room, items, links, comments } or null. remote: { room, items: Map, links: Map, comments: Map }.
// known: Set of item, link and comment ids this device has seen on the server.
export function merge(local, remote, known) {
  const room = !local ? { ...clean(remote.room) }
    : (remote.room.updated || 0) > (local.room.updated || 0) ? { ...clean(local.room), ...clean(remote.room), id: local.room.id } : clean(local.room);
  const pick = (mine, theirs) => {
    const out = [];
    const ids = new Set([...mine.keys(), ...theirs.keys()]);
    for (const id of ids) {
      const a = mine.get(id); const b = theirs.get(id);
      if (a && b) out.push((b.updated || 0) > (a.updated || 0) ? clean(b) : a);
      else if (b) out.push(clean(b));
      else if (a && !known.has(id)) out.push(a);
    }
    return out;
  };
  const byId = (list) => new Map((list || []).map((x) => [x.id, x]));
  const out = { room };
  for (const kind of KINDS) out[kind] = pick(byId(local?.[kind]), remote[kind] || new Map());
  return out;
}

// What to write so the server holds `state`, given what it held: { writes: [[path, data]], deletes: [path] }.
// Paths are relative to rooms/{roomId}: '' for the room itself, 'items/x', 'links/y'.
export function diff(server, state, extra = {}) {
  const writes = [];
  const deletes = [];
  const room = { ...roomDoc(state.room), ...extra };
  if (!server.room || !same(stripServer(server.room), room)) writes.push(['', room]);
  for (const kind of KINDS) {
    const was = server[kind] || new Map();
    const now = new Map((state[kind] || []).map((x) => [x.id, clean(x)]));
    for (const [id, data] of now) if (!same(was.get(id), data)) writes.push([`${kind}/${id}`, data]);
    for (const id of was.keys()) if (!now.has(id)) deletes.push(`${kind}/${id}`);
  }
  return { writes, deletes };
}

function stripServer(room) {
  const { id, ...rest } = room;
  return rest;
}

// Every file a room's state uses: each take of each recording, pictures, the finished track.
export function mediaIds(state) {
  const ids = new Set();
  for (const it of state?.items || []) {
    if (it.media) ids.add(it.media);
    for (const t of it.takes || []) if (t.media) ids.add(t.media);
  }
  if (state?.room?.finished?.media) ids.add(state.room.finished.media);
  if (state?.room?.album?.cover) ids.add(state.room.album.cover); // its album's cover travels with it
  return [...ids];
}

export function chunks(bytes, size = CHUNK) {
  const out = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.subarray(i, i + size));
  return out.length ? out : [new Uint8Array(0)];
}

export const lower = (email) => String(email || '').trim().toLowerCase();
export const isEmail = (text) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower(text));
