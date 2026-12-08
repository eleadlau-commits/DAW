# Room

One song's room, full screen.

- **Web ⟷ Song.** The same material in two shapes: the web (where things were dropped, a little
  tilted, with lineage lines) and the song (sections as bands in order). The switch morphs between
  them; the slider scrubs the morph (`layout.js`: `webLayout`, `songLayout`, `mix`, `ease`).
- **Fates in the morph.** Placed material flies into its section; material that fed a placed piece
  tucks in behind it; undecided material waits in "Not in the song yet"; binned material sinks to
  the Bin, faded. The bar at the top shows the four shares.
- **Drag.** In the web a card moves anywhere. In the song it lands in the section under it, in
  order, or in the bin (on a touch screen, drag by the grip).
- **Add**: Record (uses `recorder`), Lyrics, Words, Picture (big photos are shrunk), Audio file.
- **Open a card**: write, listen or look; choose its section; Put in the bin / Bring it back;
  Grow (a new item from this one, kept as lineage); see what it grew from and into; Delete.
- **Sections**: rename, move up or down, remove (material goes back to undecided), Add a section
  (the method's suggestions, or any name).
- **Read**: the song as a sheet: sections in order, lyrics large, words as notes, memos to play.
- **Delete this song** (trash).

Offers `room` (`open(roomId)`, `kindIcon`). Defines `room.tools` (`{ id, label, icon, order, onClick(roomId) }`).
Saved data: `shape` → `{ roomId: 0..1 }`, where each room's slider was left.
