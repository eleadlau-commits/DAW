// What changed in each version of Ripple, newest first. Shown from the version mark on Home, and
// kept in step with CHANGELOG.md at the repo root. Every merged change adds an entry here and
// raises "version" in app/app.json (see CLAUDE.md).

export const CHANGES = [
  { v: '0.23.1', date: '2026-12-14', notes: [
    'The dotted lines from lyrics and words to the moment they hang on are hidden while you work. Press Transform (its tab, or its icon on the folded panel rail) to see them; they hide again when you switch to another panel. Dragging a box\'s pin still shows its line.',
    "Fixed: a line could run right through a tall box hung below a recording. It now leaves from the box's edge that faces the moment."] },
  { v: '0.23.0', date: '2026-12-13', notes: [
    'Fixed: no sound on iPhones and iPads. With the ring/silent switch on silent, the phone muted everything Ripple played; Ripple now tells the phone it plays music, so you hear it like a music app (Safari 16.4 or later). Sound also wakes on your first touch, and comes back after a call, Siri or the lock screen.',
    'If a phone can\'t play a recording\'s format, Ripple now says so, instead of saying there is nothing to play.'] },
  { v: '0.22.0', date: '2026-12-13', notes: [
    'Recording clips have a new look: a light tint in the song\'s colour fading along the clip from its coloured start edge, and a round play ring sitting on that edge, half outside it, so it is easy to hit with a trackpad and never covers the sound. The name, takes and length sit below the clip. Drawn as a line still works as before.',
    'Fixed: the play button at the top of a song room did nothing until the song had a draft, though it looked ready. Now it plays the song\'s recordings on the time scale when there is no draft yet, and the draft once there is one; press it again to pause.'] },
  { v: '0.21.0', date: '2026-12-13', notes: [
    'Albums hold together on Home: an open album is a bay. Its songs are smoked glass held top and foot by the album\'s dark frame, numbered in the album\'s order, closer together, with a gap before and after, so they no longer look like loose songs.',
    'The album page: click (or tap) a pulled-out album plate again, or press Album page on it, to see that album alone: its plate and its songs. The dark line at the top, Esc, or the plate again goes back to every song.',
    'Sharing keeps an album whole: each song now carries its place in the album, so the album arrives in the same order for the person you share it with, and in .ripple files. Albums made before are numbered once, in today\'s order.',
    'Fixed: opening a .ripple file and choosing Keep both did nothing. Copies of an album\'s songs now become an album of their own, "(copy)", with its cover, beside the original.'] },
  { v: '0.20.0', date: '2026-12-13', notes: [
    'Press and hold to organise Home. Hold a song, album or collection and it lifts off the row: slide it left or right to move it, or drop it on the tray below to put it in an album (or a collection), start a new one, take it out, or delete it. There is no Edit mode any more.',
    'Hold and let go (or right-click) for a pane\'s own menu: open, rename, album or collection, colour, share, save as a file, delete or unmake.',
    'The Library is now a sheet: on a phone it rises from the bottom and is pulled down to close. Hold a song and drag it onto an album with your finger (dragging there didn\'t work on phones before), or an album onto a collection. Select ticks several songs or whole albums to put them in an album, share, save or delete together. Press L to open it.',
    'A calmer top bar: the menu, search and the Library. On a phone the wordmark sits in the middle and search opens from a button. Account is in the menu.',
    'Alt+\u2190 / \u2192 moves the song in front at any time; the context-menu key (or Shift+F10) opens its menu.'] },
  { v: '0.18.0', date: '2026-12-13', notes: [
    'Home: song names are much easier to read. They are larger and heavier, set tighter so the letters join into words, ink-dark on every pane (coloured songs and Unsorted too), and each stands on a soft frosted band along its pane\'s edge so nothing on the panes behind shows through the letters.',
    'Home: depth. The panes further back turn milky and nearly solid, so you no longer see every pane stacked behind them, and what is written on them softens; the song in front stays clear and every name stays sharp. Switch it off in Settings, Look (Depth of field).',
    'One type system: names in capitals use the same sizes and letter spacing across the app (the caption under the row, Add a song, albums and collections).'] },
  { v: '0.17.1', date: '2026-12-13', notes: [
    'Fixed: the play button on a recording in a song room often ignored presses, above all while something else was playing (its icon was redrawn on every frame, so a press lost its target). It now answers on the first press.',
    'The recording play button stays at least 14 pixels on screen when the canvas is zoomed far out, and takes presses a little around it too, so it is easy to hit with a trackpad.'] },
  { v: '0.17.0', date: '2026-12-09', notes: [
    'Collections: a much thicker, darker block holding albums, its depth striped with the albums\' edges. It opens into its albums and folds back into one block like an album does. In Edit, put an album in a collection or start a new one; rename, move or unmake a collection.',
    'Library (beside Edit): the plain folder tree of collections, albums and songs, in the glass and plate look. Click anything to go straight to it (its album and collection open on the way); drag a song onto an album or an album onto a collection to move it.',
    'New .ripple files: one file with two layers inside, the writing (every take, lyric, note, picture and comment) and the listening (the finished drafts, in order, with covers). Save a song, an album, a collection or everything as a full workspace or a small listening copy. Audio and pictures are stored as themselves (mp3, wav, png...), not as text. Older .ripple and .briktion files still open.',
    'Fixed: with many songs, panes could cover the buttons in Home\'s top bar.'] },
  { v: '0.16.0', date: '2026-12-09', notes: [
    'Albums: a solid, dark plate on Home with a cover picture (PNG, JPEG or WebP), standing taller than the glass panes. Its songs stand right after it; click the plate twice (or Enter) to fold them into the one plate, and again to open it.',
    'In Edit, put a song in an album or start a new one from the song\'s album menu; on the plate, rename it, choose its cover, move the whole album along the row, or unmake it (the songs stay).',
    'Share the album (on the pulled-out plate) shares every song in it with one email, cover included; songs added to a shared album later are shared with the same people automatically.'] },
  { v: '0.15.0', date: '2026-12-09', notes: [
    'Edit Home: press Edit beside the search to arrange the songs. Bring a song to the front and move it left or right (Alt+arrow keys work too), rename it in place, or delete it (it asks first). The order is kept; Unsorted stays first and Add a song last. Press Done (or Enter or Esc) to finish.'] },
  { v: '0.14.2', date: '2026-12-09', notes: [
    'The logo\'s "Flowstate" line is now the size and spacing of the approved design: larger and closer, running to the wordmark\'s centre line, with the long p ending level with it.'] },
  { v: '0.14.1', date: '2026-12-09', notes: [
    'Home: Add a song is back at the right end, and the songs stand in the order they were made, so a new song appears on the right beside Add a song. The row no longer reshuffles when you work on a song.',
    'Each recording has a small fold button on its bar (shows on hover): fold it to a line, or open it back to its waveform.',
    'A recording\'s play mark is now a plain dark triangle, like the song panes, instead of a white triangle on a dark dot.',
    'The top bar\'s play button plays the song\'s draft, like the pane\'s play mark on Home, and is grey while the song has no draft. It is a plain dark triangle now too. Space still plays the recordings on the time scale when nothing is selected.',
    'Buttons take the first press: panel close marks now have a full-size press area (before, only the thin cross itself counted), and a panel no longer redraws under your finger mid-press, which swallowed clicks.',
    'On a phone: tap a panel tab to switch to it or its × to close it (taps did nothing before); swipe the panel sheet down to put it away; small dialogs close with a swipe down too.'] },
  { v: '0.14.0', date: '2026-12-09', notes: [
    'Home: Add a song is now the first pane, on the left; Unsorted comes next, then the songs, newest first, so a new song stands right beside it.',
    'Home: with a song pulled out, the next and back arrows (and the arrow keys) bring out the next song in its place.',
    'Home: the pulled-out song glows white around its edge.',
    'Send to is in the item\'s Properties, and on a new right-click menu on any item (Send to, Comment here, Put in the bin, Delete). It has left History.',
    'The misty glow behind room items is off by default; turn it on in Settings, Rooms.',
    'Play buttons follow one rule everywhere: press to play, press again to pause, press once more to carry on. Takes and the finished track in the panels now carry on from where they paused and show pause while they play.',
    'Space: pauses whatever is playing; otherwise plays the selected recording, or the song. It never fires while typing and never also presses the button that has focus. Hold Space and drag to pan, as before.'] },
  { v: '0.13.0', date: '2026-12-09', notes: [
    '"Open in Lite" in a song\'s top bar opens the song in Ripple Lite, the arrangement DAW, in a new tab, with its recordings as clips (web only; Lite\'s address is in Settings).'] },
  { v: '0.12.0', date: '2026-12-09', notes: [
    'The room\'s top bar runs the full width, with both rails beneath it; Back to all songs is on the top bar.',
    'An arrow at the top of the panel rail folds it; the top bar\'s hide-panels button is gone (P still hides them).',
    'Home\'s floor line curves along the same arc the panes glide on.',
    'Each pane\'s edge shows its own glass colour (grey for clear glass, the song\'s colour when it has one), not teal.',
    'Menus, account and settings are frosted glass like the panes, with grey text.',
    'One type system: Instrument Sans everywhere, lyrics included, on one scale of sizes.'] },
  { v: '0.11.1', date: '2026-12-09', notes: ['Fixed: the folded panel rail showed the word "null" under its last icon.', 'Fixed: a panel opened from the folded rail slid under the top bar.'] },
  { v: '0.11.0', date: '2026-12-09', notes: [
    'The panel column folds to icons from its own edge (double-click it, or drag it narrow); no separate button.',
    'Folded, each icon opens just its own panel beside the rail.',
    'Every panel tab shows its close mark, so the Timeline and others can be closed (middle-click works too).',
    'Room files are now .ripple files; older .briktion files still open.',
    'No separate rotate tool: whatever is selected has a small round handle above it to turn it. Exact angles are in Transform.',
    'The tool rail and the panel rail share one look.'] },
  { v: '0.10.0', date: '2026-12-09', notes: [
    'Each pane\'s draft plays from its very edge: a triangle 20% down, its line as long as the draft.',
    'A song with no draft shows a grey triangle and a line fading out halfway.',
    'The row glides along a curvier arc.',
    'Versions are marked: this list, and a prompt to reload when a new version arrives.'] },
  { v: '0.9.0', date: '2026-12-09', notes: ['New logo: a five-stroke mark, a new wordmark and new app icons.'] },
  { v: '0.8.0', date: '2026-12-09', notes: [
    'Panes turn left so titles face you; a click pulls a pane out over the others.',
    'Repeated controls removed from rooms (one place for each thing).'] },
  { v: '0.7.0', date: '2026-12-09', notes: ['Room panels as tabs that dock or float, workspaces, and the Anchors, Timeline, Versions and History panels.'] },
  { v: '0.6.0', date: '2026-12-09', notes: ['One panel per job in rooms, comments on the canvas in layers, recordings as simple lines, a top bar for the song only.'] },
  { v: '0.5.0', date: '2026-12-09', notes: ['Glass to the top of the window, CD-like hover, a smoother row with a scroll bar, sharp room zoom.'] },
  { v: '0.4.0', date: '2026-12-09', notes: ['Home as glass blinds; rooms in glass.'] },
  { v: '0.3.0', date: '2026-12-09', notes: ['The misty glass look, light by default.'] },
  { v: '0.2.0', date: '2026-12-08', notes: ['Ripple: flowstate. Rooms with a time scale, anchored lyrics, stacked takes and comment layers.'] },
  { v: '0.1.0', date: '2026-12-08', notes: ['The first version, with shared songs.'] },
];
