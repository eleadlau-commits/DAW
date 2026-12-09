# Room

One song's workspace, full screen (`app.shell.showScreen('room', …)`, `#song-<id>` in the address).

- **Left strip**: back to Home, the title written down the edge, the song's tags in their colours,
  and a bar of fates (in the song · feeding it · undecided · bin).
- **Top bar**: play the song and its time, the title, tools (Select V, Hand H, Rotate R), add
  (Record, Lyrics, Note, Picture, Audio file), undo/redo, zoom, `room.tools` (share, save as file),
  and the panel.
- **Canvas** (`canvas.js`): endless, pan with empty space / wheel / Space / middle button / two
  fingers, zoom with Ctrl or ⌘ + wheel or pinch, 0 fits everything.
- **Time scale** (`objects.js` `makeRuler`): ticks, section markers (drag a flag, double-click the
  line for a new one), the end handle sets the length, click to put the playhead there. It can stand
  at any angle; everything placed on it turns with it.
- **Recording strips**: on the time scale in a lane (they play with the song) or free on the canvas
  at their own angle (Shift while dragging keeps one free). Waveform, play, takes (the stack button
  flips to the next take; the panel lists them, star the one in use), comment points.
- **Lyric and note boxes**: double-click to write in place; versions A, B, C… on the box (the
  starred one is in use). The **pin** under a box hangs it on a moment: drop it on the time scale
  (the song's time) or on a strip (a moment of that recording, so it moves with it); drop it in
  empty space to let go. A hung box keeps its offset in the anchor's own frame, so it follows when
  the line or strip moves or turns, and lights up while that moment plays.
- **Rotate tool** (`rotate.js`): a dial on the pivot (clicks onto 15° steps; Shift for none; Alt for
  tenths), an exact angle field, ±15/±1/±0.1 nudges, pivot choice, and a shelf of odd angles
  (Dutch 12°, Earth tilt 23.4°, Golden 61.8°, Golden angle 137.5°…, Surprise). `[` and `]` nudge.
- **Docks** (`dock.js`): panels stacked in columns; each folds, closes (Window menu brings it back)
  and each column collapses to icons. Saved as 'docks'. One panel per job:
  - **Properties** (`panel.js`): what the selection is: name, takes or versions, anchor, tags,
    lineage, send to another song, bin, delete; for the song its title, tags, sections, finished
    track and method; for a comment its words, anchor and layer.
  - **Transform** (`transform.js`): X, Y, W and angle as typed numbers (arrows nudge, Shift ×10),
    turn 90° and level; time and lane for a recording on the time scale; the time scale's place,
    length, angle and zoom of time.
  - **Appearance** (`appearance.js`): colour, text size, a recording drawn as Waveform or Line
    (`item.look`, else `room.stripLook`); the song's colour.
  - **Objects**: every item, newest first; click to select and bring it into view.
  - **Comment layers** and **Comments** (`comments.js`), a dock of their own: show, hide, rename,
    choose the layer new comments go in (`room.activeLayer`), delete; every comment by layer.
- **Comments on the canvas** (`notes.js`): each comment is a pin or a card (`commentLook`) at its own
  place (`comment.x`, `comment.y`), with a thread to its anchor: an item (a moment of a recording,
  words of a version), a section, a moment of the time scale (`target: 'ruler'`), or none
  (`'room'`, floating). Drag to move, drag its corner dot onto anything to re-anchor, double-click
  to reword. The Comment tool (C) places one where you click.
- **Force fields**: every item casts a misty glow on the canvas behind it, in its kind's colour, as
  strong as its fate (in the song strongest, binned barely there), brightening while it plays.
- Keys: Space play/pause, V/H/R/C, P panels, Delete, Ctrl/⌘+Z and Shift+Ctrl/⌘+Z, Esc, + − 0.

Rules with tests: `geometry.js` (ruler and strip frames, anchors, drops, snapping).

## Song colour and miniature

`room.color` (set on Home or in the Song panel) tints the room: `--tint`, the accent, the canvas
wash and the force fields. The `room` service also offers `miniature(id)`: an SVG of the room's
canvas (time scale, sections, strips, boxes, pictures) for its pane on Home; see miniature.js.
