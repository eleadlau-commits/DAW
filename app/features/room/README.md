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
- **Turning** (`rotate.js`) is part of the selection tool, as in a design app: whatever is
  selected gets a round handle on a stalk above it; drag it to turn (clicks onto 15° steps; Shift for
  none; Alt for tenths; wheel for 1°). `[` and `]` nudge. Exact angles go in the Transform panel.
  There is no separate rotate tool.
- **Workbench** (`workbench.js`): the right-hand column folds to a rail of icons from its own left
  edge (double-click it, or drag it narrow; drag or double-click again to open). Folded, each icon
  opens only its own panel beside the rail (Esc or a click elsewhere puts it away). Every tab shows
  its close mark; middle-click closes too. Panels in tab groups that dock on the right (stacked), along the
  bottom (side by side), or float as small windows (move by the title bar, resize at the corner).
  Drag a tab onto another group's tabs to join it, onto a dock for a group of its own there, or
  anywhere else to float it; drag a floating window onto a dock to dock it. Workspaces (Essentials,
  Write, Arrange, Review) are switched and reset from the Window menu, which also shows and hides
  each panel. Saved as 'workbench'. On a phone every panel shares one sheet. One panel per job:
  - **Properties** (`panel.js`): what it is: name or words (the version in use), tags, delete; for
    the song its title, tags, sections, finished track and method; for a comment its words, anchor
    and layer.
  - **Versions** (`versions.js`): a recording's takes, or a box's versions side by side (star one).
  - **History** (`versions.js`): lineage as a small tree, fate, grow from it, send, bin.
  - **Transform** (`transform.js`): X, Y, W and angle as typed numbers (arrows nudge, Shift ×10),
    turn 90° and level; time and lane for a recording on the time scale; the time scale itself.
  - **Appearance** (`appearance.js`): colour, text size, Waveform or Line; the song's colour.
  - **Anchors** (`anchors.js`): what a box hangs on, the moment (typed, nudged, from the playhead,
    or scrubbed on the target's waveform or sections), offset, turns with it or stays level
    (`anchor.level`), let go; what hangs on a recording or the time scale; every anchor; shift
    everything after a moment, snap hung words to sections.
  - **Timeline** (`timeline.js`, bottom): the song on one flat line: sections (drag, double-click to
    add), recordings (drag in time), hung words (drag to re-time), comments; click to cue.
  - **Objects**, **Comments** and **Comment layers** (`comments.js`).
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
