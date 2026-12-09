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
- **The ends.** Unsorted is first. The last pane is **Add a song**, and nothing stands past either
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

One rule: **one pane, one shift.** A single upright pane of glass stands over the R of "Ripple",
the same object the home screen is made of. Behind the pane the R moves right by 0.07 of the
type size and softens, which is what glass does to what is behind it. Nothing else is added: no
colour, no gradient, no outline, only the text colour.

- Pane width 0.36 of the type size, starting at the R's stem; a bright left edge, a faint right one.
- "Ripple" is set in Archivo (wide, weight 560, width 116%): squat and blocky, little contrast.
  Only its five letters ship (app/fonts/archivo-ripple.woff2, 3 KB, OFL).
- The mark is the R with its pane; the wordmark is "Ripple" with the same pane; "flowstate"
  hangs from the pane's left edge in Instrument Serif italic at 0.36 of the type size: hard
  glass above, soft flow below.
- All lengths are in em, so the lockup scales as one piece and works in both skins.
