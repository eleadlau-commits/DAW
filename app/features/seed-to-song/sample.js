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
// `lift` shifts every note (in semitones), `swing` stretches the long notes: two takes of one idea.
export function sampleWav({ lift = 0, swing = 1, notes = [[392, 0.35], [440, 0.35], [523.25, 0.6], [440, 0.3], [392, 0.3], [329.63, 0.9]] } = {}) {
  const rate = 22050;
  const k = 2 ** (lift / 12);
  const ns = notes.map(([f, d]) => [f * k, d >= 0.5 ? d * swing : d]);
  const total = ns.reduce((sum, [, d]) => sum + d, 0);
  const n = Math.floor(total * rate);
  const data = new Int16Array(n);
  let at = 0;
  for (const [f, d] of ns) {
    const len = Math.floor(d * rate);
    for (let i = 0; i < len && at + i < n; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.04) * Math.min(1, (d - t) / 0.12);
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t);
      const v = Math.sin(2 * Math.PI * f * vib * t) * 0.6 + Math.sin(4 * Math.PI * f * vib * t) * 0.15 + Math.sin(6 * Math.PI * f * t) * 0.05;
      data[at + i] = Math.max(-1, Math.min(1, v * env * 0.5)) * 32767;
    }
    at += len;
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o, x) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  new Int16Array(buf, 44).set(data);
  return { blob: new Blob([buf], { type: 'audio/wav' }), seconds: Math.round(total * 100) / 100 };
}

// A longer, slower line for the verse: the motif turned downwards.
const VERSE = [[329.63, 0.5], [349.23, 0.5], [392, 0.8], [349.23, 0.4], [329.63, 0.4], [293.66, 1.2], [261.63, 0.5], [293.66, 0.5], [329.63, 1.4]];

// Builds the sample song through the material service: a time scale with sections, recordings
// laid in lanes (one with two takes), lyrics hung on the song and on a recording (one with two
// versions), a free, tilted idea strip, a picture, notes, a binned idea, tags and comments.
export async function makeSample(material) {
  const room = material.createRoom({ title: 'Night bus home', method: 'seed-to-song' });
  const id = room.id;
  material.updateRoom(id, { ruler: { x: 140, y: 380, angle: 0, seconds: 40, pps: 34 } });
  const [intro, verse, chorus] = material.room(id).markers;
  material.updateMarker(id, intro.id, { t: 0 });
  material.updateMarker(id, verse.id, { t: 6 });
  material.updateMarker(id, chorus.id, { t: 20 });
  material.addTag(id, 'late night', '#6f8cff');
  material.addTag(id, 'demo', '#5ee3a1');

  const verseWav = sampleWav({ notes: VERSE });
  const hum1 = sampleWav();
  const hum2 = sampleWav({ lift: 2, swing: 1.25 });
  const idea = sampleWav({ lift: -5, notes: [[392, 0.25], [392, 0.25], [440, 0.5], [349.23, 0.9]] });

  const verseRec = await material.addItem(id, { kind: 'memo', text: 'Verse melody', seconds: verseWav.seconds, at: 6, lane: 0, takeName: 'Guide' }, verseWav.blob);
  const hum = await material.addItem(id, { kind: 'memo', text: 'Hummed on the top deck', seconds: hum1.seconds, at: 20, lane: 0, takeName: 'Take 1' }, hum1.blob);
  await material.addTake(hum.id, hum2.blob, { seconds: hum2.seconds, name: 'Take 2 (higher)' });
  const loose = await material.addItem(id, { kind: 'memo', text: 'Bridge idea?', seconds: idea.seconds, x: 700, y: 120, angle: -14 }, idea.blob);
  const pic = await material.addItem(id, { kind: 'picture', text: 'Last bus, streetlights going by', x: -160, y: 30, angle: -4, w: 240 }, new Blob([sampleSvg()], { type: 'image/svg+xml' }));
  const theme = await material.addItem(id, { kind: 'words', text: 'Theme: the city is asleep but I\'m not. Tired, warm, a bit hopeful.', x: -150, y: 250, angle: 3 });

  const verseLyr = await material.addItem(id, { kind: 'lyrics', from: pic.id, text: 'Every window dark\nexcept the one I\'m in', anchor: { to: 'ruler', t: 6, dx: 10, dy: -190 } });
  const chorusLyr = await material.addItem(id, { kind: 'lyrics', from: hum.id, text: 'Streetlights count me home\none by one by one', anchor: { to: hum.id, t: 0.4, dx: -20, dy: -200 } });
  const v = material.addVersion(chorusLyr.id, 'Streetlights walk me home\nand leave me at the door');
  material.chooseVersion(chorusLyr.id, material.item(chorusLyr.id).versions[0].id);
  await material.addItem(id, { kind: 'words', from: theme.id, text: 'Chorus should lift on "home": the higher take carries it', x: 1130, y: 110, angle: 2 });
  const rhyme = await material.addItem(id, { kind: 'words', text: 'Rhymes for bus: fuss, us, trust (too cute?)', x: 1180, y: 520, angle: -6 });
  material.bin(rhyme.id);
  material.link(loose.id, verseRec.id);

  // Two passes of comments: on a word, on a moment in a recording, on a section.
  const text = material.item(chorusLyr.id).text;
  const at = text.indexOf('home');
  material.addLayer(id, 'First listen');
  material.addComment(id, { target: chorusLyr.id, at: { version: material.item(chorusLyr.id).active, start: at, end: at + 4 }, text: 'Hold this note longer, it\'s the hook.', by: 'Sample' });
  material.addComment(id, { target: hum.id, at: { t: 1.3, take: material.item(hum.id).takes[0].id }, text: 'Lovely rise here.', by: 'Sample' });
  material.addLayer(id, 'Second listen');
  material.addComment(id, { target: `marker:${chorus.id}`, text: 'Chorus could come in two bars earlier.', by: 'Sample' });
  if (v) material.addComment(id, { target: chorusLyr.id, text: 'Version B is softer. Try both against Take 2.', by: 'Sample' });
  material.useTakeAsFinished(id, material.item(hum.id));
  void verseLyr;
  return material.room(id);
}
