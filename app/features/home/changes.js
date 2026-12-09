// What changed in each version of Ripple, newest first. Shown from the version mark on Home, and
// kept in step with CHANGELOG.md at the repo root. Every merged change adds an entry here and
// raises "version" in app/app.json (see CLAUDE.md).

export const CHANGES = [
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
