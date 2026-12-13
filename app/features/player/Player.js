// Player: one playhead for the whole app. Plays a song's timeline (every recording on its ruler,
// its chosen take, in time), one recording (or one take of it), or any file such as the finished
// track. Offers the `player` service:
//   playSong(roomId, from), playRecording(itemId, from, takeId?), playMedia(mediaId, from, key?)
//   toggle(), pause(), stop(), seek(t), cueSong(roomId, t), cueRecording(itemId, t), state → { mode, roomId, itemId, takeId, key, t, playing, end }
//   onTick(fn) → stop listening   (fn(state) every frame while playing, and on every change)
//   peaks(mediaId, n) → Promise<Float32Array|null>, duration(mediaId) → Promise<seconds|null>
// Saved data: none.

import { Feature } from 'folio';
import { schedule, peaks } from './schedule.js';

export default class Player extends Feature {
  start() {
    this.m = this.use('material');
    this.buffers = new Map(); // mediaId → Promise<AudioBuffer|null>
    this.peakCache = new Map();
    this.undecodable = new Set(); // media this browser could not decode (a format it does not play)
    this.listeners = new Set();
    this.st = { mode: null, roomId: null, itemId: null, takeId: null, key: null, t: 0, playing: false, end: 0 };
    this.sources = [];
    const self = this;
    this.provide('player', {
      get state() { return { ...self.st, t: self.now() }; },
      playSong: (roomId, from = 0) => this.playSong(roomId, from),
      playRecording: (itemId, from = 0, takeId = null) => this.playRecording(itemId, from, takeId),
      playMedia: (mediaId, from = 0, key = mediaId) => this.playMedia(mediaId, from, key),
      toggle: () => this.toggle(),
      pause: () => this.pause(),
      stop: () => this.stop(),
      seek: (t) => this.seek(t),
      cueSong: (roomId, t) => this.cue({ mode: 'song', roomId, itemId: null, takeId: null, key: `song:${roomId}` }, t),
      cueRecording: (itemId, t) => { const item = this.m.item(itemId); const take = this.m.activeTake(item); if (take) this.cue({ mode: 'rec', roomId: item.room, itemId, takeId: take.id, key: `rec:${itemId}:${take.id}` }, t); },
      onTick: (fn) => { this.listeners.add(fn); return () => this.listeners.delete(fn); },
      peaks: (mediaId, n = 200) => this.peaks(mediaId, n),
      duration: async (mediaId) => (await this.buffer(mediaId))?.duration ?? null,
    });
    // iPhones and iPads: unlock sound on the first touch, so the first press of a play button is heard.
    const unlock = () => { if (this.unlock()) for (const t of ['pointerdown', 'touchend', 'keydown']) window.removeEventListener(t, unlock, true); };
    for (const t of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(t, unlock, true);
    this.on('material:changed', ({ room, quiet }) => {
      // A song playing while its timeline changes picks the change up where it is.
      if (!quiet && this.st.playing && this.st.mode === 'song' && this.st.roomId === room) this.playSong(room, this.now());
    });
  }

  ctx() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ac = new AC();
    }
    // 'suspended' before the first touch, 'interrupted' on iPhones after a call, Siri or the lock screen.
    if (this.ac.state !== 'running' && this.ac.state !== 'closed') this.ac.resume().catch(() => {});
    return this.ac;
  }

  // Music, not a notification sound: on an iPhone with the ring/silent switch on silent, Web Audio is
  // muted unless the page says it plays media (Safari 16.4+). Recording switches it back (see recorder).
  session() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* older browsers */ }
  }

  // Called inside a touch: wakes the audio context and plays one silent frame, which is what Safari
  // needs before any later sound is heard. Returns true once sound is running.
  unlock() {
    this.session();
    const ac = this.ctx();
    if (!ac) return true;
    try {
      const src = ac.createBufferSource();
      src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
      src.connect(ac.destination);
      src.start(0);
    } catch { /* nothing to unlock */ }
    return ac.state === 'running';
  }

  buffer(mediaId) {
    if (!mediaId) return Promise.resolve(null);
    if (!this.buffers.has(mediaId)) {
      this.buffers.set(mediaId, (async () => {
        const blob = await this.m.mediaBlob(mediaId);
        const ac = this.ctx();
        if (!blob || !ac) return null;
        const data = await blob.arrayBuffer();
        try {
          // Older Safari only has the callback form of decodeAudioData.
          return await new Promise((ok, no) => { const p = ac.decodeAudioData(data, ok, no); if (p?.then) p.then(ok, no); });
        } catch {
          this.undecodable.add(mediaId);
          return null;
        }
      })());
    }
    return this.buffers.get(mediaId);
  }

  async peaks(mediaId, n) {
    const key = `${mediaId}:${n}`;
    if (this.peakCache.has(key)) return this.peakCache.get(key);
    const buf = await this.buffer(mediaId);
    if (!buf) return null;
    const chans = [];
    for (let i = 0; i < Math.min(2, buf.numberOfChannels); i++) chans.push(buf.getChannelData(i));
    const p = peaks(chans, n);
    this.peakCache.set(key, p);
    return p;
  }

  now() {
    if (!this.st.playing || !this.ac) return this.st.t;
    return Math.min(this.st.end || Infinity, this.base + (this.ac.currentTime - this.started));
  }

  halt() {
    for (const s of this.sources) { try { s.onended = null; s.stop(); } catch { /* already stopped */ } }
    this.sources = [];
    cancelAnimationFrame(this.raf);
  }

  async begin(clips, from, st) {
    this.session();
    const ac = this.ctx();
    if (!ac) { this.toast('This browser cannot play audio.'); return; }
    const token = (this.token = (this.token || 0) + 1);
    const loaded = await Promise.all(clips.map(async (c) => ({ ...c, buf: await this.buffer(c.media) })));
    if (token !== this.token) return; // something else started meanwhile
    this.halt();
    const ready = loaded.filter((c) => c.buf).map((c) => ({ ...c, duration: Math.min(c.buf.duration, c.duration || c.buf.duration) }));
    const plan = schedule(ready, from);
    const end = Math.max(st.end || 0, plan.end);
    if (from >= end && end > 0) from = 0;
    const replan = from === 0 ? schedule(ready, 0) : plan;
    const t0 = ac.currentTime + 0.03;
    for (const s of replan.starts) {
      const c = ready.find((x) => x.id === s.id);
      const src = ac.createBufferSource();
      src.buffer = c.buf;
      src.connect(ac.destination);
      src.start(t0 + s.delay, s.offset, s.duration);
      this.sources.push(src);
    }
    if (!replan.starts.length && !(st.end > from)) {
      const cannot = loaded.some((c) => this.undecodable.has(c.media));
      this.toast(ready.length ? 'Nothing to play from here.'
        : cannot ? 'This device can\'t play this recording\'s format. Open the song on a computer, or update the phone\'s software.'
          : 'Nothing to play yet: record something first.');
      return;
    }
    this.base = from;
    this.started = t0;
    this.st = { ...st, t: from, end, playing: true };
    this.loop();
  }

  loop() {
    const t = this.now();
    this.emitTick();
    if (this.st.playing && t >= this.st.end - 0.005) { this.halt(); this.st = { ...this.st, t: this.st.end, playing: false }; this.emitTick(); return; }
    if (this.st.playing) this.raf = requestAnimationFrame(() => this.loop());
  }

  emitTick() {
    const s = { ...this.st, t: this.now() };
    for (const fn of this.listeners) { try { fn(s); } catch { /* a broken listener never stops playback */ } }
  }

  playSong(roomId, from = 0) {
    const room = this.m.room(roomId);
    if (!room) return;
    const clips = this.m.items(roomId).filter((i) => i.kind === 'memo' && i.at != null && !i.binned && i.media)
      .map((i) => ({ id: i.id, media: i.media, at: i.at, duration: i.seconds }));
    return this.begin(clips, from, { mode: 'song', roomId, itemId: null, takeId: null, key: `song:${roomId}`, end: 0 });
  }

  playRecording(itemId, from = 0, takeId = null) {
    const item = this.m.item(itemId);
    const take = takeId ? item?.takes?.find((t) => t.id === takeId) : this.m.activeTake(item);
    if (!take) return this.toast('This strip has no take yet.');
    return this.begin([{ id: take.id, media: take.media, at: 0, duration: take.seconds }], from, { mode: 'rec', roomId: item.room, itemId, takeId: take.id, key: `rec:${itemId}:${take.id}`, end: 0 });
  }

  playMedia(mediaId, from = 0, key = mediaId) {
    return this.begin([{ id: mediaId, media: mediaId, at: 0, duration: 0 }], from, { mode: 'media', mediaId, roomId: null, itemId: null, takeId: null, key, end: 0 });
  }

  pause() {
    if (!this.st.playing) return;
    const t = this.now();
    this.halt();
    this.token = (this.token || 0) + 1;
    this.st = { ...this.st, t, playing: false };
    this.emitTick();
  }

  stop() {
    this.halt();
    this.token = (this.token || 0) + 1;
    this.st = { ...this.st, t: 0, playing: false };
    this.emitTick();
  }

  toggle() {
    if (this.st.playing) return this.pause();
    return this.resume(this.st.t);
  }

  resume(t) {
    const s = this.st;
    if (s.mode === 'song') return this.playSong(s.roomId, t);
    if (s.mode === 'rec') return this.playRecording(s.itemId, t, s.takeId);
    if (s.mode === 'media') return this.playMedia(s.mediaId, t, s.key);
    return null;
  }

  // Moves the playhead of a song or a recording without starting it (or, if that is what is
  // playing, jumps there and keeps playing).
  cue(st, t) {
    if (this.st.key === st.key && this.st.playing) return this.seek(t);
    if (this.st.playing) { this.halt(); this.token = (this.token || 0) + 1; }
    this.st = { ...this.st, ...st, t: Math.max(0, t), playing: false, end: 0 };
    this.emitTick();
    return null;
  }

  seek(t) {
    const target = Math.max(0, t);
    if (this.st.playing) return this.resume(target);
    this.st = { ...this.st, t: target };
    this.emitTick();
    return null;
  }
}
