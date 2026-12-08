# Briktion (built with Folio)

Song rooms for planning music: each song's room holds voice memos, lyrics, words and pictures, laid
out by a songwriting method, and morphs from a messy web into the song's structure.

**Read `folio/README.md` before changing anything** (slots, services, events, storage, the rules).

## Principles (from the core design)

Material outlives method (changing a method never loses an item) · history is first-class (lineage
links survive edits and deletes) · the method is data · guide, don't gate · layout is only a view of
the same items · every item has a fate (song, feeding, undecided, bin) and the morph shows it.

## Features

| Feature | What it does | Requires (uses) | Offers |
|---|---|---|---|
| `material` | The world: rooms, items, lineage, sections, fates; files in IndexedDB | | service `material`; slot `methods`; event `material:changed` |
| `seed-to-song` | The first, general method (as data) and the sample room | material | adds to `methods` |
| `recorder` | Voice memos from the microphone | | service `recorder` |
| `room` | A room full screen: web ⟷ song morph, drag, add, edit, grow, bin, sections, Read | material (seed-to-song, recorder) | service `room`; slot `room.tools` |
| `roomfile` | Save a room as a `.briktion` file and open one | material (room) | adds to `room.tools`, `header.buttons` |
| `rooms` | The Songs tab | material (room) | adds to `views` |
| `sync` | Firebase sign-in and Firestore sync of shared songs | material (room) | adds to `account`, `room.tools`, `settings` |

## How to work on it

1. New work is a new feature folder (`python build.py new-feature <id> --requires material`).
2. Talk to other features only through services, slots and events.
3. Rules go in small files with tests (`model.js`, `layout.js`, `plan.js`, `bundle.js`, `pick.js`).
4. **Keep people's songs safe.** Never rename a saved key or a Firestore field; bring old data across
   with `this.storage.once(...)`. The app's `id` (`briktion`) and `native.appId` never change.
5. Run `python build.py test` and fix everything before handing over.
6. Branches are `claude/<what>`; never push straight to `main`.
