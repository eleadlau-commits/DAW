# Material

The core of Briktion: songs (rooms), the material in them, what grew from what, the song's
sections, each item's fate, and the methods that shape a room. Shows nothing itself.

## The model (`model.js`)

- **room** `{ id, title, method, sections: [{ id, name }], created, updated }`
- **item** `{ id, room, kind, text, media?, mime?, seconds?, section, order, binned?, x?, y?, created, updated }`.
  Kinds: words, lyrics, memo (voice memo), picture. `section` null = not in the song. `x, y` = its place in the web.
- **link** `{ id, room, from, to, kind: 'grew' }`: `to` grew out of `from`. No loops; deleting an item
  passes its lineage through to what grew from it.
- **fate** (worked out, never stored): `song` (in a section), `feeding` (not in the song, but
  something that grew from it is; `host` is the nearest such item), `loose` (undecided), `bin`
  (kept aside; never deleted).
- **method**: plain data offered through the `methods` slot. Changing a room's method changes nothing else.

## The `material` service

`rooms()`, `room(id)`, `items(roomId)`, `item(id)`, `links(roomId)`, `inSection(roomId, sectionId)`,
`parents(id)`, `children(id)`, `fates(roomId)`, `progress(roomId)` → `{ total, placed, fates, decided, share, counts }`,
`methods()`, `method(id)`, `createRoom({ title, method })`, `renameRoom`, `setMethod`, `removeRoom`,
`addItem(roomId, fields, blob?)` (with `fields.from` it grows from that item), `updateItem`, `removeItem`,
`link`, `unlink`, `place(itemId, sectionId|null, index?)`, `bin(itemId, binned)`, `addSection`, `renameSection`,
`moveSection`, `removeSection`, `mediaUrl(id)`, `mediaBlob(id)`, `putMedia(id, blob)`, `snapshot(roomId)`,
`adopt({ room, items, links })`, `save(roomId)`. Event: `material:changed` `{ room }`.

## Slots

`methods`: `{ id, name, about, sections, suggest, kinds, stages: [{ id, name, hint }], prompts, stageOf?(p), order }`.

## Saved data

`world` → `{ rooms, items, links }`. Recordings and pictures: IndexedDB `briktion-media` (`media.js`).
