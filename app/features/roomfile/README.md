# Room files

Songs as one `.ripple` file. Version 3 (`ripple/3`, `layers.js` + `zip.js`) is a zip with two layers:
the **writing** (each whole room: takes, lyrics, notes, pictures, comments) and the **listening** (the
finished drafts in order, with album and collection details and covers). Files inside are stored as
themselves (mp3, wav, webm, png, jpg). A file holds one song, an album, a collection or everything.

- **Save as a file** (a room's top bar; an album's or collection's plate on Home; the Library's
  Save everything) asks: **Full workspace** (both layers, every file) or **Listening copy** (the
  listening layer with just the drafts and covers).
- **Open a room file** (menu) opens version 3 and the older JSON files (`ripple/2`, `briktion/1`,
  `briktion/2`, read by `bundle.js`). A listening copy opens as songs holding just their draft.
  Songs you already have ask once: Replace, or Keep both (copies with fresh ids).
- `roomfile.text(id)` still gives one room as `ripple/2` JSON (Ripple Lite reads it).

Saved data: none.
