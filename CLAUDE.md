# Ripple: flowstate (built with Folio; app id `briktion`)

A songwriting workspace. Home shows every song as a pane of glass in a row like vertical blinds; each song's
room is a canvas with its time scale (any angle, with sections), recordings with stacked takes,
lyrics with alternative versions hung on moments of the song or of a recording, notes, pictures,
and comments in layers. Desktop-first (`"frame": "workspace"`, Folio 1.18), still works on phones.

**Read `folio/README.md` before changing anything** (slots, services, events, storage, the rules),
and **`DESIGN.md` before changing how anything looks or moves** (simplicity, one material: glass,
colour from the song, motion on springs, editor layout).

## Principles (from the core design)

Material outlives method (changing a method never loses an item) · history is first-class (lineage
links survive edits and deletes; takes and versions are kept side by side) · the method is data ·
guide, don't gate · every item has a fate (song, feeding, undecided, bin) · anchoring must never
lose a box: deleting what it hangs on re-hangs it or frees it in place · every change can be undone.

## Features

| Feature | What it does | Requires (uses) | Offers |
|---|---|---|---|
| `material` | The world (format 2): rooms (time scale, markers, tags, layers, finished track), items (takes, versions, anchors), lineage, comments, fates, undo per room; files in IndexedDB | | service `material`; slot `methods`; event `material:changed` |
| `player` | Web Audio: the song's timeline, one recording or file, waveforms | material | service `player` |
| `seed-to-song` | The first, general method (as data) and the sample song | material | adds to `methods` |
| `recorder` | Voice memos from the microphone | | service `recorder` |
| `room` | A song's workspace: canvas, time scale, strips, boxes, pins, a turn handle on the selection, panels in tab groups that dock or float, workspaces, anchors, timeline, comments on the canvas | material (player, recorder, seed-to-song) | service `room`; slot `room.tools` |
| `home` | The songs as glass blinds (spring motion), Unsorted first, Add a song last, quick capture; albums (dark plates) and collections (thick blocks) carried on the songs; Edit; Library tree | material (room, player, recorder, sync, roomfile) | adds to `views`, `settings` |
| `roomfile` | `.ripple` files (format 3: zip, writing + listening layers) for a song, album, collection or everything; full workspace or listening copy; opens older JSON files | material (room) | service `roomfile`; adds to `room.tools`, `header.buttons` |
| `lite` | "Open in Lite": hands the room to Ripple Lite (the arrangement DAW, `Ripple-DAW` repo) in a new tab (web only) | material (roomfile, room) | adds to `room.tools`, `settings` |
| `sync` | Firebase sign-in and Firestore sync of shared songs (items, links, comments, every file); sharing a whole album or collection | material (room) | service `sync`; adds to `account`, `room.tools`, `settings` |

## How to work on it

1. New work is a new feature folder (`python build.py new-feature <id> --requires material`).
2. Talk to other features only through services, slots and events.
3. Rules go in small files with tests (`model.js`, `geometry.js`, `schedule.js`, `blinds.js`, `miniature.js`, `plan.js`, `bundle.js`, `pick.js`, `albums.js`, `layers.js`, `zip.js`).
4. **Keep people's songs safe.** Never rename a saved key or a Firestore field; bring old data across
   with `this.storage.once(...)`. The app's `id` (`briktion`) and `native.appId` never change.
5. Run `python build.py test` and fix everything before handing over.
6. Branches are `claude/<what>`; never push straight to `main`.
7. **Mark every version.** Each change that will be merged raises `version` in `app/app.json`
   (minor for features, patch for fixes) and adds an entry, newest first, to both
   `app/features/home/changes.js` (shown from the version mark on Home) and `CHANGELOG.md`. The newest
   entry's version must match app.json. After merging, tag the merge commit `v<version>`.
