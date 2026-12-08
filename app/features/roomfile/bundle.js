// The .briktion file: one JSON object holding a room, its items and links, and every file it
// uses as base64. Format 'briktion/1'.

export const FORMAT = 'briktion/1';

export function toBase64(bytes) {
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  return btoa(s);
}

export function fromBase64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// snapshot: { room, items, links }; files: { [mediaId]: { mime, data } }
export function pack(snapshot, files) {
  return JSON.stringify({ format: FORMAT, saved: Date.now(), ...snapshot, files });
}

// Returns { room, items, links, files } or throws an Error with a message for people.
export function unpack(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This isn\'t a Briktion room file.'); }
  if (!data || data.format !== FORMAT || !data.room?.id) throw new Error('This isn\'t a Briktion room file.');
  return { room: data.room, items: Array.isArray(data.items) ? data.items : [], links: Array.isArray(data.links) ? data.links : [], files: data.files && typeof data.files === 'object' ? data.files : {} };
}

// A copy with fresh ids, so a file can be opened beside the room it came from.
export function renew(bundle, newId) {
  const map = new Map();
  const id = (old, prefix) => { if (!map.has(old)) map.set(old, newId(prefix)); return map.get(old); };
  const room = { ...bundle.room, id: id(bundle.room.id, 'r'), title: `${bundle.room.title} (copy)`, sections: bundle.room.sections.map((s) => ({ ...s, id: id(s.id, 's') })) };
  const items = bundle.items.map((i) => ({ ...i, id: id(i.id, 'i'), room: room.id, section: i.section == null ? null : id(i.section, 's'), ...(i.media ? { media: id(i.media, 'm') } : {}) }));
  const links = bundle.links.map((l) => ({ ...l, id: id(l.id, 'l'), room: room.id, from: id(l.from, 'i'), to: id(l.to, 'i') }));
  const files = Object.fromEntries(Object.entries(bundle.files).map(([k, v]) => [id(k, 'm'), v]));
  return { room, items, links, files };
}

export const fileName = (title) => `${String(title || 'song').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'song'}.briktion`;
