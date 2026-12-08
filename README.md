# Ripple: flowstate

**A songwriting workspace.** Every song is a pane of glass on a turning cylinder. Open one and you
are in its room: a canvas with the song's time scale, your recordings laid along it with their
takes stacked, lyrics hung on the exact moment they belong to (of the song, or of one recording),
alternative versions side by side, notes, pictures, and comments in layers.

- **Live:** https://eleadlau-commits.github.io/DAW/
- **Android:** `Ripple.apk` on the Releases page, built on every merge to `main`.

## Using it

- **Home:** drag, scroll or use ← → to turn the cylinder; click the front pane to open the song.
  The bar on each pane is the song's length; its head plays the latest draft (the finished track).
  **Unsorted** comes first, for ideas with no song yet: record or jot one straight from Home.
- **In a song:** Record (lands on the time scale at the playhead), Lyrics, Note, Picture, Audio file.
  Drag a strip into a lane under the time scale to put it in the song. Drag a box's **pin** onto
  the time scale or a recording to anchor it there; it follows when they move or turn.
- **Takes and versions:** record more takes onto a strip and star the one in use; give a lyric box
  versions A, B, C… and flip between them.
- **Rotate (R):** turn the time scale, or anything, to any angle, odd ones included.
- **Comments:** on a word, a moment in a recording, a section, a picture or the whole song, in
  passes you can hide or delete at any time.
- **Share this song** with your partner by email (Firebase, see `app/features/sync/README.md`), or
  **Save as a file** and send it. Ctrl/⌘+Z undoes anything.

## For developers

Built with **Folio** (`folio/`, 1.18 with the desktop-first workspace frame; see `folio/README.md`):
each feature is a folder in `app/features/` and `python build.py` assembles the app.
`python build.py test` runs every test, including the delete-a-folder test;
`python build.py serve` runs it at http://localhost:8000. See `CLAUDE.md` for the features and rules.
