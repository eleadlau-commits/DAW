// The .ripple file, version 3: one zip holding songs (one, an album, a collection or everything)
// in two layers, so the finished music can be used on its own, like a music player's library,
// apart from the writing behind it.
//
//   manifest.json          { format: 'ripple/3', kind, title, saved, layers, songs: [ids, in order] }
//   listening/tracks.json  { tracks: [{ song, n, title, color, album, finished }] }
//                          (album: { id, title, cover?, collection? }; finished: the draft, or null)
//   writing/<songId>.json  { room, items, links, comments }: the whole room (full workspace only)
//   files.json             { [mediaId]: { mime, path } }
//   files/<mediaId>.<ext>  each file as itself: mp3, wav, webm, png, jpg...
//
// A listening copy has only the listening layer and the files it needs (drafts and covers).
// Older files (ripple/2 and briktion JSON) are read by bundle.js.

export const FORMAT3 = 'ripple/3';
export const KINDS = ['song', 'album', 'collection', 'library'];

const EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg',
  'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
export const extFor = (mime) => EXT[String(mime || '').split(';')[0].trim().toLowerCase()] || 'bin';

const clean = (x) => JSON.parse(JSON.stringify(x ?? null));

// The listening layer's entry for one song.
export function track(room, n) {
  return { song: room.id, n, title: room.title, color: room.color || null, album: room.album ? clean(room.album) : null, finished: room.finished ? clean(room.finished) : null };
}

// What a file holds. snapshots: [{ room, items, links, comments }] in order; mode: 'full' | 'listening'.
// Returns { manifest, tracks, writing, media: [ids] }; mediaOf(snapshot) lists a room's files.
export function plan({ kind = 'song', title = '', snapshots, mode = 'full', mediaOf, now = Date.now() }) {
  const full = mode !== 'listening';
  const tracks = snapshots.map((s, i) => track(s.room, i + 1));
  const media = new Set();
  for (const t of tracks) { if (t.finished?.media) media.add(t.finished.media); if (t.album?.cover) media.add(t.album.cover); }
  if (full) for (const s of snapshots) for (const id of mediaOf(s)) media.add(id);
  return {
    manifest: { format: FORMAT3, kind: KINDS.includes(kind) ? kind : 'song', title: String(title || snapshots[0]?.room.title || 'Ripple'), saved: now, layers: full ? ['writing', 'listening'] : ['listening'], songs: snapshots.map((s) => s.room.id) },
    tracks,
    writing: full ? snapshots.map(clean) : [],
    media: [...media],
  };
}

// The zip's entries. files: Map(mediaId → { mime, bytes }).
export function entries(p, files) {
  const index = {};
  const out = [{ name: 'manifest.json', bytes: JSON.stringify(p.manifest, null, 1) }, { name: 'listening/tracks.json', bytes: JSON.stringify({ tracks: p.tracks }, null, 1) }];
  for (const s of p.writing) out.push({ name: `writing/${s.room.id}.json`, bytes: JSON.stringify(s) });
  for (const id of p.media) {
    const f = files.get(id);
    if (!f) continue;
    const path = `files/${id}.${extFor(f.mime)}`;
    index[id] = { mime: f.mime || '', path };
    out.push({ name: path, bytes: f.bytes });
  }
  out.push({ name: 'files.json', bytes: JSON.stringify(index, null, 1) });
  return out;
}

// Reads the zip's contents (Map name → bytes). Returns { kind, title, layers, songs: [{ snapshot | null,
// track }], files: Map(mediaId → { mime, bytes }) }, or throws an Error with a message for people.
export function read(map) {
  const dec = new TextDecoder();
  const json = (name) => { const b = map.get(name); if (!b) return null; try { return JSON.parse(dec.decode(b)); } catch { return null; } };
  const manifest = json('manifest.json');
  if (!manifest || manifest.format !== FORMAT3 || !Array.isArray(manifest.songs)) throw new Error('This isn\'t a Ripple file.');
  const tracks = new Map((json('listening/tracks.json')?.tracks || []).filter((t) => t?.song).map((t) => [t.song, t]));
  const songs = [];
  for (const id of manifest.songs) {
    const w = json(`writing/${id}.json`);
    const snapshot = w?.room?.id ? { room: w.room, items: w.items || [], links: w.links || [], comments: w.comments || [] } : null;
    const t = tracks.get(id) || (snapshot ? track(snapshot.room, songs.length + 1) : null);
    if (snapshot || t) songs.push({ snapshot, track: t });
  }
  if (!songs.length) throw new Error('This Ripple file has no songs in it.');
  const files = new Map();
  for (const [id, f] of Object.entries(json('files.json') || {})) { const b = map.get(f?.path); if (b) files.set(id, { mime: f.mime || '', bytes: b }); }
  return { kind: manifest.kind || 'song', title: manifest.title || '', layers: manifest.layers || [], songs, files };
}

// A song from a listening copy: a room with just its title, colour, album and draft.
export function roomFromTrack(t, now = Date.now()) {
  const room = { id: t.song, kind: 'song', title: t.title || 'Untitled', color: t.color || null, finished: t.finished || null, created: now, updated: now };
  if (t.album) room.album = t.album;
  return { room, items: [], links: [], comments: [] };
}
