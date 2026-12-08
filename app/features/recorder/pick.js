// Which recording format this browser can make. Opus in WebM is small and clear (Chrome, Firefox,
// Android); Safari and iPhone make MP4 (AAC). 64 kbit/s keeps a minute of humming near 0.5 MB.

export const CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const BITRATE = 64000;
export const MAX_SECONDS = 600;

export function pickType(isSupported) {
  for (const type of CANDIDATES) {
    try { if (isSupported(type)) return type; } catch { /* keep looking */ }
  }
  return '';
}

export function clock(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
