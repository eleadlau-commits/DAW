// Albums on Home: pure rules, no DOM, so they can be tested.
//
// An album is not a record of its own. Each song in it carries room.album = { id, title, cover?,
// collection?, n? } (cover: a media id; collection: { id, title }, the collection the album is in;
// n: the song's place in the album, from 1, so the album's order travels with it when shared). That way an album travels with its songs: a shared song brings its album
// with it, and the album is gone once no song is in it. Its title and cover are read from the song
// that changed them last.

// The row's units, in order: a loose song; an album (at the place of its first song) with all its
// songs; or a collection (at the place of its first album) with all its albums. songs: rooms in
// Home's order.
export function units(songs) {
  const out = [];
  const byCollection = new Map();
  for (const u of albumUnits(songs)) {
    const c = u.kind === 'album' ? u.collection : null;
    if (!c) { out.push(u); continue; }
    let k = byCollection.get(c.id);
    if (!k) { k = { kind: 'collection', id: c.id, title: c.title || 'Untitled collection', albums: [], newest: -1 }; byCollection.set(c.id, k); out.push(k); }
    k.albums.push(u);
    if (u.newest > k.newest) { k.newest = u.newest; k.title = c.title || k.title; }
  }
  return out;
}

function albumUnits(songs) {
  const out = [];
  const byAlbum = new Map();
  for (const room of songs) {
    const a = room.album?.id ? room.album : null;
    if (!a) { out.push({ kind: 'song', room }); continue; }
    let u = byAlbum.get(a.id);
    if (!u) { u = { kind: 'album', id: a.id, title: a.title || 'Untitled album', cover: a.cover || null, songs: [], newest: -1 }; byAlbum.set(a.id, u); out.push(u); }
    u.songs.push(room);
    // The song changed last speaks for the album's title and cover.
    if ((room.updated || 0) > u.newest) { u.newest = room.updated || 0; u.title = a.title || u.title; u.cover = a.cover || null; u.collection = a.collection?.id ? a.collection : null; }
  }
  // Inside an album, its own order (n) comes first; songs with no number yet keep Home's order.
  for (const u of out) if (u.kind === 'album') u.songs = sortByPlace(u.songs);
  return out;
}

const place = (r) => (Number.isFinite(r.album?.n) ? r.album.n : Infinity);
const sortByPlace = (songs) => songs.map((r, i) => [r, i]).sort((a, b) => place(a[0]) - place(b[0]) || a[1] - b[1]).map(([r]) => r);

// Numbers every album's songs 1, 2, 3... in the order given (rooms: in the wanted order). Returns
// [[roomId, n]] for the songs whose number must change.
export function numbering(rooms) {
  const count = new Map();
  const out = [];
  for (const r of rooms) {
    const id = r.album?.id;
    if (!id) continue;
    const n = (count.get(id) || 0) + 1;
    count.set(id, n);
    if (r.album.n !== n) out.push([r.id, n]);
  }
  return out;
}

// The number for a song joining an album: after its last song.
export const nextPlace = (rooms, albumId) => rooms.reduce((most, r) => (r.album?.id === albumId ? Math.max(most, Number.isFinite(r.album.n) ? r.album.n : 0) : most), 0) + 1;

export const flatten = (list) => list.flatMap((u) => (u.kind === 'collection' ? flatten(u.albums) : u.kind === 'album' ? u.songs.map((r) => r.id) : [u.room.id]));

// Every album, inside collections or not.
export const allAlbums = (list) => list.flatMap((u) => (u.kind === 'collection' ? u.albums : u.kind === 'album' ? [u] : []));

// Moves a unit (a loose song or a whole album) one place left or right; returns the new order of
// song ids, or null if it can't move.
export function moveUnit(list, match, dir) {
  const k = list.findIndex(match);
  const j = k + dir;
  if (k < 0 || j < 0 || j >= list.length) return null;
  const next = list.slice();
  [next[k], next[j]] = [next[j], next[k]];
  return flatten(next);
}

// Moves a song one place within its album; returns the new order of song ids, or null.
export function moveInAlbum(list, roomId, dir) {
  const u = allAlbums(list).find((x) => x.songs.some((r) => r.id === roomId));
  if (!u) return null;
  const k = u.songs.findIndex((r) => r.id === roomId);
  const j = k + dir;
  if (j < 0 || j >= u.songs.length) return null;
  const songs = u.songs.slice();
  [songs[k], songs[j]] = [songs[j], songs[k]];
  const swap = (x) => (x === u ? { ...u, songs } : x.kind === 'collection' ? { ...x, albums: x.albums.map(swap) } : x);
  return flatten(list.map(swap));
}

// Moves an album one place within its collection; returns the new order of song ids, or null.
export function moveInCollection(list, albumId, dir) {
  const c = list.find((x) => x.kind === 'collection' && x.albums.some((a) => a.id === albumId));
  if (!c) return null;
  const k = c.albums.findIndex((a) => a.id === albumId);
  const j = k + dir;
  if (j < 0 || j >= c.albums.length) return null;
  const albums = c.albums.slice();
  [albums[k], albums[j]] = [albums[j], albums[k]];
  return flatten(list.map((x) => (x === c ? { ...c, albums } : x)));
}
