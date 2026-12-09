# Lite

Opens a song in Ripple Lite (github.com/eleadlau-commits/Ripple-DAW), the arrangement DAW, for
tracks, mixing and export.

## What it adds

- **Open in Lite** in an open room's top bar (web only). It opens Lite in a new tab and hands it
  the room as a `.briktion` file, recordings included, through `postMessage` (see `handoff.js`).
- A **Ripple Lite** section in Settings: Lite's address, empty for Lite's own site.

## What it needs

- **Requires:** material
- **Uses if present:** roomfile (to pack the song; without it the button says so), room

## What it saves on the phone

- `url`: Lite's address, or `''` for https://eleadlau-commits.github.io/Ripple-DAW/app/web/.

## How to check it works

1. Run `python build.py serve` and open the app.
2. Open a song, press Open in Lite: Lite opens in a new tab with the song's recordings as clips.
3. Run `python build.py test`.
