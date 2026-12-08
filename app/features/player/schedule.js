// What to start, and when, to play a song's timeline from time `from`. No audio here: plain numbers.
// clips: [{ id, at, duration }] → [{ id, delay, offset, duration }] (only what is still to sound),
// plus the end of the song.

export function schedule(clips, from) {
  const out = [];
  let end = 0;
  for (const c of clips) {
    if (!(c.duration > 0)) continue;
    const stop = c.at + c.duration;
    end = Math.max(end, stop);
    if (stop <= from) continue;
    const delay = Math.max(0, c.at - from);
    const offset = Math.max(0, from - c.at);
    out.push({ id: c.id, delay, offset, duration: c.duration - offset });
  }
  return { starts: out, end };
}

// A waveform as n peaks (0..1) from channel data.
export function peaks(channels, n) {
  const len = channels[0]?.length || 0;
  const out = new Float32Array(n);
  if (!len) return out;
  const step = len / n;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step); const b = Math.min(len, Math.floor((i + 1) * step));
    let p = 0;
    const stride = b - a > 2048 ? 4 : 1; // long stretches: every 4th sample is plenty
    for (const ch of channels) for (let j = a; j < b; j += stride) { const v = Math.abs(ch[j]); if (v > p) p = v; }
    out[i] = p;
    if (p > max) max = p;
  }
  if (max > 0) for (let i = 0; i < n; i++) out[i] = Math.min(1, out[i] / max);
  return out;
}
