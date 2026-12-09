# Ripple design principles

Ripple should feel like one calm object: glass, light and the song's own colour. Every screen,
from Home to a room to a dialog, follows the same few rules.

## 1. Simplicity: the simplest mark that carries the meaning
- A play control is a triangle on a line. The line's height is the song's length. Nothing else.
- A pane is plain glass. No grooves, patterns or textures that don't say anything. (The record
  grooves were removed for this reason.)
- One label per idea, said once. If something is already shown, it is not repeated nearby.
- Add something only when it carries information. Take something away when it stops doing that.

## 2. One material: glass
- Home's panes, the room's rail, top bar, panel and text boxes are all the same sheet. They use the
  same recipe (`--glass-face` and `--glass-rim` in home/style.css): a pale face, a bright far edge,
  the sheet's faint green-grey thickness along the near edge, and a lit top.
- Glass frosts when you need to read it (a pulled-out pane, a panel). It stays clear when it is
  only showing that something is there.
- The light is a photographer's sweep: a pale wall and a soft floor. Panes stand on that floor and
  are faintly reflected in it.

## 3. Colour comes from the song
- The interface itself is ink on pale grey. The only colours are a song's own colour, which tints
  its pane and its whole room, and the kind colours (recording, lyrics, picture, note).

## 4. Motion follows physics
- Everything moves on springs, never at a constant speed, and nothing stops dead.
- Home behaves like vertical blinds. The slats swing toward you as the row moves, and the swing
  ripples outward from the middle. They settle when you let go.
- Things change by morphing, not by cutting. A pane grows into its room, the words under Home
  cross-fade, and a pulled pane's details arrive one after another.

## 5. Editors work like editors
- Rooms follow the layout of professional desktop editors, such as Adobe's apps:
  - a tool rail on the left (the tools, then the things you can add);
  - a top bar for the song only (play, title, undo, zoom, Window); nothing about the selection
    sits there: the selection lives in the panels, and its place and turn only in Transform;
  - panels, **one per job**, never mixed: Properties (what it is), Versions, History, Transform
    (where it sits and how it is turned, as typed numbers), Appearance (how it looks), Anchors (what
    hangs on what, and when), Timeline, Objects, Comments, Comment layers;
  - panels sit in tab groups that dock right or bottom or float, and move by dragging their tabs;
    workspaces (Essentials, Write, Arrange, Review) switch whole layouts. Where everything is, is
    remembered;
  - dense and aligned: 28px title bars, 26px fields, short labels (X, Y, W, °), hairline dividers.
- Comments are objects on the canvas: pins (or cards) in their layer's colour, each with a thread to
  what it is anchored to, or floating.
- Keyboard shortcuts and cursor behaviour stay as they are (new tools only add keys, such as C).

## 6. Type
- Song titles and headings use spaced capitals (Instrument Sans, 600, tracking about .3em).
- Lyrics use Instrument Serif italic. Body text uses Instrument Sans.
- The wordmark has its own rules. See app/features/home/README.md.
