# Home

The first screen: every song is a pane of glass, standing in a row like the slats of a vertical
blind, all turned to the left: each pane's left edge, with its title and its draft, is nearest you
(see `DESIGN.md` at the repo root for the principles).

- **Moving.** Drag, scroll, use the scroll bar, or ← → Home End. The row runs along a shallow arc
  (the middle nearest, the sides bending away) and settles on a pane on a spring. The panes keep
  their angle while the row moves. The motion maths is in `blinds.js` (tested). `Home.js` runs one
  animation loop that only runs while something is moving.
- **Choosing.** The pane in front stands a little right of the middle. Hover slides it a little out
  along its own face, like a CD from a rack. A click (or Enter) pulls it: it slides left out from
  under its right-hand neighbour and over the panes before it, then turns toward you and settles in
  the middle, frosts, and its details arrive one by one. Later panes are drawn over earlier ones
  (that is how they overlap at this angle), so nothing jumps to the front. A second click opens the
  room: the pane grows to fill the window and the room appears through it. Esc, or a click on empty
  space, puts it back.
- **Edit.** The Edit button beside the search arranges Home: the front song can be moved left or right (Alt+←/→), renamed in place, or deleted after a confirm. The order is saved ('order'); songs not in it follow in the order they were made. In Edit a click only brings a pane to the front.
- **Albums** (albums.js). An album is carried by its songs: each has room.album = { id, title, cover? }, so sharing a song brings its album and cover, and an album ends when its last song leaves. On Home it is a solid dark plate (dark comes through albums, light stays with songs in the making) at the place of its first song, followed by its songs unless folded ('folded'). Edit puts songs in albums and moves whole albums.
- **Collections** carry the same way, on the album: room.album.collection = { id, title }. A collection is a thicker dark block at the place of its first album, followed by its albums unless folded.
- **Library** (beside Edit): the folder tree (collection, album, song); a click reveals the pane (opening what it is in), drag moves songs into albums and albums into collections. Saved data: 'libShut' (the tree's closed folders).
- **The ends.** Unsorted is first, then the songs in the order they were made (newest on the right), and the last pane is **Add a song**. Nothing stands past either
  end. There is no separate New song button.
- **On a pane.** The title runs down the left edge. Beside it, a line shows the song's
  length on a log scale, topped by a triangle that plays the latest draft (Space). Pulled out, a
  pane shows its tags, a few lyric lines, its room's canvas in miniature (the room service's
  `miniature(id)`), what it holds, and the song's colours.
- **Song colour.** `room.color` (one of the material service's `ROOM_TINTS`, or none for clear
  glass) tints the pane and its whole room.
- **Settings → Look → Pane density** (saved as `density`, 0 to 1) sets how close the panes stand.
- Saved: `front` (the pane last in the middle) and `density`. The old `skin` key is no longer read:
  there is one look.
- Home also sets `html[data-skin="panes"]`. Rooms, menus and dialogs key their glass styling off it.

## Mark and wordmark (logo.js)

One rule: **one pane, one shift.** A single upright pane of glass stands over the first stroke (the
R's stem), the same object the home screen is made of. Behind the pane the stroke moves right and
softens, which is what glass does to what is behind it. Nothing else is added: no colour, no
gradient, no outline, only the text colour.

- **The mark** is the five upright strokes of "Ripple" (R, i, p, p, l) as five bars at the same
  lengths as in the word, scaled together until the mark is square, and staggered up and down like a
  recording. No dot. `logo(size, { sub: true })` also puts a small "Flowstate" under it, as wide as the mark.
- **The wordmark** varies the same strokes: a short i with a round dot (its centre on the line of the
  p's top), a short first p, a long second p that ends level with "Flowstate", a tall l. The R has
  an angular outer corner, curved inside corners (a square one at the bottom left of the counter)
  and a curved leg with sharp feet; the p's stem runs straight into its bowl; the e's lower arm is
  nearly flat. "Flowstate" (Instrument Serif italic, squashed, spaced) runs to the word's centre line.
- Both are inline SVG outlines, built from the letters of Archivo (OFL, see app/fonts/OFL-archivo.txt)
  and reshaped, so no font ships for them. The favicon and app icons (app/icons) are the same mark on
  the app's ink.
