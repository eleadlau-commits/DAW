// Albums on Home: pure rules, no DOM, so they can be tested.
//
// An album is not a record of its own. Each song in it carries room.album = { id, title, cover? }
// (cover: a media id). That way an album travels with its songs: a shared song brings its album
// with it, and the album is gone once no song is in it. Its title and cover are read from the song
// that changed them last.

// The row's units, in order: a loose song, or an album (at the place of its first song) with all
// its songs. songs: rooms in Home's order.
export function units(songs) {
  const out = [];
  const byAlbum = new Map();
  for (const room of songs) {
    const a = room.album?.id ? room.album : null;
    if (!a) { out.push({ kind: 'song', room }); continue; }
    let u = byAlbum.get(a.id);
    if (!u) { u = { kind: 'album', id: a.id, title: a.title || 'Untitled album', cover: a.cover || null, songs: [], newest: -1 }; byAlbum.set(a.id, u); out.push(u); }
    u.songs.push(room);
    // The song changed last speaks for the album's title and cover.
    if ((room.updated || 0) > u.newest) { u.newest = room.updated || 0; u.title = a.title || u.title; u.cover = a.cover || null; }
  }
  return out;
}

export const flatten = (list) => list.flatMap((u) => (u.kind === 'album' ? u.songs.map((r) => r.id) : [u.room.id]));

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
  const u = list.find((x) => x.kind === 'album' && x.songs.some((r) => r.id === roomId));
  if (!u) return null;
  const k = u.songs.findIndex((r) => r.id === roomId);
  const j = k + dir;
  if (j < 0 || j >= u.songs.length) return null;
  const songs = u.songs.slice();
  [songs[k], songs[j]] = [songs[j], songs[k]];
  return flatten(list.map((x) => (x === u ? { ...u, songs } : x)));
}
