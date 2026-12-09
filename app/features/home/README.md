# Home

The first screen: every song is a pane of glass, standing in a row like the slats of a vertical
blind, all turned the same way (see `DESIGN.md` at the repo root for the principles).

- **Moving.** Drag, scroll, or use ← → Home End. The slats swing toward you while the row moves,
  and the swing ripples outward from the middle. When you let go, the row settles on a pane on a
  spring. The motion maths is in `blinds.js` (tested). `Home.js` runs one animation loop that only
  runs while something is moving.
- **Choosing.** Hover lifts a pane. A click (or Enter) pulls it out: it comes forward, frosts, and
  its details arrive one by one. A second click opens the room: the pane grows to fill the window
  and the room appears through it. Esc, or a click on empty space, puts it back.
- **The ends.** Unsorted is first. The last pane is **Add a song**, and nothing stands past either
  end. There is no separate New song button.
- **On a pane.** The title runs down the left edge. On the right edge, a line shows the song's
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
