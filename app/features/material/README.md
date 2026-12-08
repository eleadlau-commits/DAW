# Material

The core of Ripple: songs (rooms), the material in them, what grew from what, anchors, takes,
lyric versions, comments in layers, each item's fate, undo per room, and the methods that shape a
room. Shows nothing itself.

## The model (`model.js`, format 2; format 1 is converted by `mend` on load)

- **room** `{ id, kind: 'song'|'unsorted', title, method, tags: [{ id, name, color }],
  ruler: { x, y, angle, seconds, pps }, markers: [{ id, t, name }], layers: [{ id, name, created, hidden? }],
  finished: { media, mime, seconds, name } | null, created, updated }`. The room `unsorted` always exists.
- **item** `{ id, room, kind, x, y, angle, w?, color?, size?, tags: [tagId], binned?, created, updated }` and by kind:
  - words / lyrics: `versions: [{ id, text, created }]`, `active`, `text` (= the active version),
    `anchor: { to: 'ruler' | recordingId, t, dx, dy } | null` (dx, dy in the anchor's own turned frame).
  - memo: `takes: [{ id, media, mime, seconds, name, created }]`, `active`, `media/mime/seconds` (= the
    active take), `at` (seconds on the ruler, or null = free on the canvas), `lane`.
  - picture: `media`, `mime`, `text` (caption).
- **link** `{ id, room, from, to, kind: 'grew' }`: `to` grew out of `from`. No loops; deleting an item
  passes its lineage through to what grew from it.
- **comment** `{ id, room, target: itemId | 'room' | 'marker:<id>', at: { t, take } | { version, start, end } | null,
  layer, text, by, created }`.
- Deleting a recording re-hangs the words hung on it onto the ruler at the same song time (or frees
  them where they were); deleting a take or version removes only the comments pinned to it.

## The `material` service

Reading: `rooms()` (songs, newest first), `unsorted()`, `room(id)`, `items(roomId)`, `item(id)`, `links`,
`comments(roomId)`, `commentsOn(roomId, target)`, `parents(id)`, `children(id)`, `fates(roomId)`,
`progress(roomId)`, `length(roomId)`, `anchorTime(item)`, `activeTake(item)`, `sectionAt(room, t)`,
`methods()`, `method(id)`, and `M` (the model's functions).
Rooms: `createRoom`, `updateRoom` (incl. `ruler`), `renameRoom`, `removeRoom`, `setFinished(roomId, blob, { name, seconds })`,
`useTakeAsFinished(roomId, item)`, `addTag`, `removeTag`. Items: `addItem(roomId, fields, blob?)` (with
`fields.from` it grows from that item), `updateItem(id, changes, { quiet })`, `removeItem(id, places)`,
`moveToRoom`, `bin`, `link`. Takes: `addTake(itemId, blob, { seconds, name })`, `chooseTake`, `renameTake`,
`removeTake`. Versions: `addVersion`, `chooseVersion`, `setVersionText(itemId, vId, text, { quiet })`,
`removeVersion`. Anchors and sections: `setAnchor(itemId, anchor|null)`, `addMarker`, `updateMarker`,
`removeMarker`. Comments: `addLayer`, `removeLayer`, `toggleLayer`, `addComment(roomId, { target, at, text })`,
`removeComment`. Undo: `undo(roomId)`, `redo`, `canUndo`, `canRedo` (quiet saves, e.g. typing, fold
into one step). Files: `mediaUrl`, `mediaBlob`, `putMedia`. Whole rooms: `snapshot(roomId)`, `adopt(snap)`.
Event: `material:changed` `{ room, quiet, remote }`.

## Slots

`methods`: `{ id, name, about, markers, suggest, kinds, stages: [{ id, name, hint }], prompts, stageOf?(p), order }`.

## Saved data

`world` → `{ format: 2, rooms, items, links, comments }`. Recordings and pictures: IndexedDB
`briktion-media` (`media.js`); files nothing uses are cleared on the next start.
