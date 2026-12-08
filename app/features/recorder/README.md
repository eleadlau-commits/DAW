# Recorder

Voice memos from the microphone: one big button, a live level, play back, Keep memo or Discard.
Opus in WebM where the browser can, MP4 (AAC) on iPhone and Safari, at 64 kbit/s (`pick.js`), up to
10 minutes. Offers `recorder`: `record()` → `{ blob, seconds }` or null; `available`.
Asks for the microphone on Android (`RECORD_AUDIO`) and iPhone. Saved data: none.
