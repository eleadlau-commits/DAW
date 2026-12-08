// The sample room, made once on the first visit so the app opens mid-use. Its picture is drawn
// here as an SVG and its voice memo is a short melody synthesised into a WAV file, so the sample
// needs no files of its own.

export function sampleSvg() {
  const stars = Array.from({ length: 18 }, (_, i) => {
    const x = (i * 97) % 400; const y = (i * 53) % 120;
    return `<circle cx="${x}" cy="${y + 8}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity="${0.4 + (i % 4) * 0.15}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2340"/><stop offset="1" stop-color="#c2412d"/></linearGradient></defs><rect width="400" height="260" fill="url(#s)"/>${stars}<circle cx="300" cy="70" r="26" fill="#f6e7c8"/><path d="M0 200 Q100 170 200 195 T400 185 V260 H0Z" fill="#111018"/><rect x="60" y="150" width="120" height="44" rx="10" fill="#e3b452"/><rect x="72" y="158" width="22" height="16" rx="3" fill="#1d2340"/><rect x="100" y="158" width="22" height="16" rx="3" fill="#1d2340"/><rect x="128" y="158" width="22" height="16" rx="3" fill="#1d2340"/><circle cx="85" cy="196" r="9" fill="#111018"/><circle cx="155" cy="196" r="9" fill="#111018"/></svg>`;
}

// A hummed-sounding motif: a few soft sine notes with a gentle envelope, as 16-bit mono WAV.
export function sampleWav() {
  const rate = 22050;
  const notes = [[392, 0.35], [440, 0.35], [523.25, 0.6], [440, 0.3], [392, 0.3], [329.63, 0.9]];
  const total = notes.reduce((s, [, d]) => s + d, 0);
  const n = Math.floor(total * rate);
  const data = new Int16Array(n);
  let at = 0;
  for (const [f, d] of notes) {
    const len = Math.floor(d * rate);
    for (let i = 0; i < len && at + i < n; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.04) * Math.min(1, (d - t) / 0.12);
      const v = Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(4 * Math.PI * f * t) * 0.15;
      data[at + i] = Math.max(-1, Math.min(1, v * env * 0.5)) * 32767;
    }
    at += len;
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  new Int16Array(buf, 44).set(data);
  return { blob: new Blob([buf], { type: 'audio/wav' }), seconds: total };
}

// Builds the sample room through the material service.
export async function makeSample(material) {
  const room = material.createRoom({ title: 'Night bus home (sample)', method: 'seed-to-song' });
  const [verse, chorus] = room.sections.map((s) => s.id);
  const wav = sampleWav();
  const hum = await material.addItem(room.id, { kind: 'memo', text: 'Hummed on the top deck', seconds: wav.seconds, x: 60, y: 60 }, wav.blob);
  const pic = await material.addItem(room.id, { kind: 'picture', text: 'Last bus, streetlights going by', x: 360, y: 40 }, new Blob([sampleSvg()], { type: 'image/svg+xml' }));
  const theme = await material.addItem(room.id, { kind: 'words', text: 'Theme: the city is asleep but I\'m not. Tired, warm, a bit hopeful.', x: 220, y: 260 });
  const line1 = await material.addItem(room.id, { kind: 'lyrics', text: 'Streetlights count me home\none by one by one', from: hum.id });
  await material.addItem(room.id, { kind: 'lyrics', text: 'Every window dark\nexcept the one I\'m in', from: pic.id });
  await material.addItem(room.id, { kind: 'words', text: 'Chorus should lift on "home", the hummed rise could carry it', from: theme.id });
  await material.addItem(room.id, { kind: 'words', text: 'Maybe a bridge about the driver?', x: 520, y: 300 });
  const rhyme = await material.addItem(room.id, { kind: 'words', text: 'Rhymes for bus: fuss, us, trust (too cute?)', x: 40, y: 380 });
  // The hummed memo isn't placed itself: it feeds the chorus through the line that grew from it.
  material.place(line1.id, chorus);
  material.place(theme.id, verse);
  material.bin(rhyme.id);
  return room;
}
