// Handing a song to Ripple Lite, the arrangement DAW. Flowstate opens Lite with ?from=flowstate;
// Lite says it is ready, and Flowstate answers with the song as .briktion text.
//   Lite -> Flowstate  { type: 'ripple-lite:ready' }
//   Flowstate -> Lite  { type: 'ripple-lite:song', text, name }

export const LITE_URL = 'https://eleadlau-commits.github.io/Ripple-DAW/app/web/';
export const READY = 'ripple-lite:ready';
export const SONG = 'ripple-lite:song';

// The address to open: the saved one if it is a web address, else Lite's own site.
export function liteUrl(saved) {
  let url;
  try { url = new URL(saved || LITE_URL); } catch { url = new URL(LITE_URL); }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') url = new URL(LITE_URL);
  url.searchParams.set('from', 'flowstate');
  return url.href;
}

export const originOf = (href) => new URL(href).origin;

export const isReady = (e, win, origin) => e.source === win && e.origin === origin && e.data?.type === READY;

// Waits for both the song and Lite's "ready", then sends the song once. Returns
// { song(payload), message(e) }; payload is { text, name }.
export function courier(win, origin, onSent) {
  let ready = false;
  let payload = null;
  let sent = false;
  const flush = () => {
    if (sent || !ready || !payload) return;
    sent = true;
    win.postMessage({ type: SONG, text: payload.text, name: payload.name }, origin);
    onSent?.();
  };
  return {
    song(p) { payload = p; flush(); },
    message(e) { if (isReady(e, win, origin)) { ready = true; flush(); } },
    get sent() { return sent; },
  };
}
