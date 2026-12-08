# Briktion

**Song rooms.** Each song gets a room for everything that might become it: voice memos, lyrics,
words and pictures. Throw things in as a messy web, grow one idea out of another, then watch the
room unfold into the song's structure, with a slider that morphs between the two.

- **Live:** https://eleadlau-commits.github.io/Briktion/ (once GitHub Pages is on: Settings → Pages →
  Source: GitHub Actions)
- **Android:** `Briktion.apk` on the Releases page, built on every merge to `main`.

## Using it

- **Songs** (opens first): your rooms. **+** starts a new song with a method.
- **In a room:** Record a memo, add Lyrics, Words or a Picture. Open any card to edit it, choose its
  section, **Grow** something new from it, or put it in the bin.
- **Web ⟷ Song:** switch, or drag the slider, to morph the mess into the song and back.
- **Every piece has a fate:** in the song, feeding it (something that grew from it is in the song),
  undecided, or in the bin. Nothing is ever lost by binning.
- **Read:** the song as a finished sheet.
- **Share this song** with your partner by email (needs the Firebase setup in
  `app/features/sync/README.md`), or **Save as a file** and send it.

## For developers

Built with **Folio** (`folio/`, from the Chords app; see `folio/README.md`): each feature is a folder
in `app/features/` and `python build.py` assembles the app. `python build.py test` runs every test,
including the delete-a-folder test; `python build.py serve` runs it at http://localhost:8000.
See `CLAUDE.md` for the features and the rules.
