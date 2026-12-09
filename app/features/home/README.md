# Home

The first screen (`views`, start). Every song is a pane of glass on a cylinder (`cylinder.js`:
`arc`, `logShare`, `front`, `clarity`, `within`, with tests). Turn it by dragging, scrolling, the
arrows at the sides, ← → or the dots; click the front pane (or Enter) to open the song.

A pane: the title written down its edge, its tags, a glimpse (a picture behind the glass, a few
lyric lines, its recordings on the time scale), counts by kind, and a pin standing on its side:
its height is the song's length on a log scale (filling bottom to top) and its head plays the
song's finished track (the latest draft); a song that is only a plan has a bare line. Unsorted comes first (loose
ideas, with Record an idea / Jot it down straight from Home); the last pane starts a new song.

Top: the R mark (`logo.js`: an R through rippling glass), search over titles and lyrics (`/`),
New song, account and the menu (Settings, room files, About).
**Skins** (the switch beside search, or Settings → Look; saved as 'skin', set on `html[data-skin]`
so the room follows): *Glass cylinder* (dark, panes round a cylinder) and *Close panes* (washed-out
and misty: thin frosted panes overlapping close up, the front one opened out; in the room, square
and quiet the Träumerei way, words floating without cards).
Saved data: 'front' (the pane last in front), 'skin'.

## Close panes: the crate

Every pane is turned by the same angle (54°), parallel to the next, like records in a crate seen
from the corner. Hover lifts a pane a little out along its own plane; a click pulls it out and only
then shows its content; a click on the pulled pane opens the room. Esc or a click on empty space
pushes it back. Settings → Look → Pane density (saved as 'density', 0 to 1) sets the spacing.

## Song colour and the canvas on the pane

Each song can have a colour (room.color, one of the material service's ROOM_TINTS, or none for
clear glass). Pick it from the swatches on a pulled-out pane or in the room's Song panel; it tints
the pane's glass and name, and the room's accent, canvas wash and force fields.

Every pane holds its room's canvas in miniature (the room service's `miniature(id)`, drawn by
room/miniature.js from the real positions and angles): faint through the glass in the crate, clear
once pulled out. A room with nothing on it yet shows no miniature.

Close panes is the default look, and its quiet glass styling also covers the menu, dialogs and
Settings (the "app-wide" block at the end of style.css).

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
- **Sound-wave strokes.** The four upright strokes of "ipple" (i, p, p, l) are drawn as level bars
  of different lengths, like the equaliser symbol: descenders of the p's drop, the l rises
  (`WAVES` in logo.js; the live one is `crest`, rising left to right). Each p keeps its bowl, the
  i keeps its dot, the ends stay square. "flowstate" drops below the longest stroke.
- All lengths are in em, so the lockup scales as one piece and works in both skins.
