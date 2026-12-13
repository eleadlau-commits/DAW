// The things drawn on a room's canvas: the ruler (song time, sections, playhead), recording
// strips (waveform, takes, comment points), text and lyric boxes (versions, word comments, the
// anchor pin) and pictures. Each maker returns { el, update(data) } so the room can redraw in
// place without losing what's under the pointer.

import { ui } from 'folio';
import { icon } from './icons.js';
import { tickStep, STRIP_H, MIN_STRIP_SECONDS } from './geometry.js';

const { el } = ui;
const mmss = (t) => { const s = Math.max(0, Math.round(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export { mmss };

const place = (node, x, y, angle) => { node.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg)`; };

// ---- Ruler ----

export function makeRuler(room) {
  const ticks = el('div', { class: 'rp-ticks' });
  const marks = el('div', { class: 'rp-marks' });
  const head = el('div', { class: 'rp-head', hidden: true });
  const track = el('div', { class: 'rp-track', title: 'Drag to move the time scale · click to play from here · double-click to add a section' });
  const end = el('div', { class: 'rp-end', title: 'Drag to make the song longer or shorter' });
  const node = el('div', { class: 'rp-ruler' }, track, ticks, marks, end, head);
  let key = '';
  return {
    el: node, track, end, marks, head,
    update({ ruler, markers, selected, selMarker, comments = new Map() }) {
      place(node, ruler.x, ruler.y, ruler.angle);
      const w = ruler.seconds * ruler.pps;
      node.style.width = `${w}px`;
      node.classList.toggle('sel', !!selected);
      const k = `${ruler.seconds}:${ruler.pps}`;
      if (k !== key) {
        key = k;
        const step = tickStep(ruler.pps);
        const out = [];
        for (let t = 0; t <= ruler.seconds + 1e-6; t += step / (step >= 10 ? 5 : step >= 5 ? 5 : 2)) {
          const major = Math.abs(t / step - Math.round(t / step)) < 1e-6;
          out.push(el('i', { class: major ? 'maj' : '', style: `left:${t * ruler.pps}px` }, major ? el('span', {}, mmss(t)) : null));
        }
        ticks.replaceChildren(...out);
      }
      marks.replaceChildren(...markers.map((m, i) => {
        const next = markers[i + 1]?.t ?? ruler.seconds;
        const n = comments.get(`marker:${m.id}`) || 0;
        return el('div', { class: `rp-mark${selMarker === m.id ? ' sel' : ''}`, 'data-marker': m.id, style: `left:${m.t * ruler.pps}px` },
          el('div', { class: 'rp-mark-span', style: `width:${Math.max(0, (next - m.t) * ruler.pps)}px` }),
          el('div', { class: 'rp-flag' }, el('b', {}, m.name), el('small', {}, mmss(m.t)), n ? el('em', {}, String(n)) : null));
      }));
    },
    playhead(t, ruler) {
      if (t == null) { head.hidden = true; return; }
      head.hidden = false;
      head.style.left = `${Math.max(0, Math.min(ruler.seconds, t)) * ruler.pps}px`;
    },
  };
}

// ---- Recording strip ----

export function makeStrip(api) {
  const wave = el('canvas', { class: 'rp-wave' });
  const name = el('span', { class: 'rp-sname' });
  const takes = el('button', { type: 'button', class: 'rp-takes', title: 'Takes: click to flip to the next one' });
  const play = el('button', { type: 'button', class: 'rp-splay', 'aria-label': 'Play this recording' }, icon('play'));
  const dur = el('span', { class: 'rp-sdur' });
  // Folds the strip to a line, or opens it back to its waveform (the same choice as Appearance's
  // Draw as, for this recording).
  const fold = el('button', { type: 'button', class: 'rp-sfold' });
  const dots = el('div', { class: 'rp-cdots' });
  const head = el('div', { class: 'rp-shead', hidden: true });
  const empty = el('div', { class: 'rp-sempty', hidden: true }, 'Empty strip: record a take');
  const node = el('div', { class: 'rp-strip k-memo' }, wave, empty, dots, head, el('div', { class: 'rp-sbar' }, play, name, takes, dur, fold));
  for (const b of [play, takes, fold]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
  let drawn = '';
  return {
    el: node, play, takes, fold,
    update({ item, frame, selected, fate, comments = [], hiddenLayers = new Set(), look = 'wave' }) {
      place(node, frame.origin.x, frame.origin.y, frame.angle);
      // 'line': the recording drawn simply, as its length with a triangle to play it (as a song's
      // length shows on its pane on Home); 'wave': its waveform.
      node.classList.toggle('look-line', look === 'line');
      const tip = look === 'line' ? 'Show the waveform' : 'Fold to a line';
      fold.title = tip; fold.setAttribute('aria-label', tip);
      fold.replaceChildren(icon(look === 'line' ? 'audio' : 'minus'));
      node.style.width = `${frame.width}px`;
      node.style.height = `${STRIP_H}px`;
      node.classList.toggle('sel', !!selected);
      node.classList.toggle('free', !frame.onRuler);
      node.dataset.fate = fate || 'loose';
      if (item.color) node.style.setProperty('--kc', item.color); else node.style.removeProperty('--kc');
      name.textContent = item.text || 'Recording';
      const n = item.takes.length;
      const i = item.takes.findIndex((t) => t.id === item.active);
      takes.hidden = n < 2;
      takes.replaceChildren(icon('layers'), `${i + 1}/${n}`);
      dur.textContent = item.seconds ? mmss(item.seconds) : '';
      empty.hidden = !!item.media;
      play.hidden = !item.media;
      dots.replaceChildren(...comments.filter((c) => c.at?.t != null && !hiddenLayers.has(c.layer) && (!c.at.take || c.at.take === item.active))
        .map((c) => el('i', { title: c.text, style: `left:${(c.at.t / Math.max(item.seconds || MIN_STRIP_SECONDS, MIN_STRIP_SECONDS)) * 100}%` })));
      const key = `${item.media}:${Math.round(frame.width)}`;
      if (item.media && key !== drawn) {
        drawn = key;
        const W = Math.max(40, Math.round(frame.width));
        api.peaks(item.media, Math.min(1200, Math.round(W / 3))).then((p) => drawWave(wave, p, W, STRIP_H));
      }
    },
    // Called on every frame while anything plays: the icon is swapped only when it changes, or a
    // press on the button would lose its target between down and up and never click (v0.17.1).
    playing(isPlaying) {
      if (node.classList.contains('playing') === isPlaying && play.dataset.drawn) return;
      play.dataset.drawn = '1';
      play.replaceChildren(icon(isPlaying ? 'pause' : 'play'));
      node.classList.toggle('playing', isPlaying);
    },
    playhead(t, seconds) {
      if (t == null || !(seconds > 0) || t < 0 || t > seconds) { head.hidden = true; return; }
      head.hidden = false;
      head.style.left = `${(t / Math.max(seconds, MIN_STRIP_SECONDS)) * 100}%`;
    },
  };
}

function drawWave(canvas, peaks, W, H) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  if (!peaks) return;
  g.fillStyle = getComputedStyle(canvas).color;
  const n = peaks.length; const bw = W / n; const mid = H / 2; // the name sits below the clip now
  for (let i = 0; i < n; i++) {
    const h = Math.max(1, peaks[i] * (H - 10) * 0.5);
    g.fillRect(i * bw, mid - h, Math.max(1, bw - 1), h * 2);
  }
}

// ---- Text and lyric boxes ----

// Splits text into runs, marking the character ranges that comments point at.
export function marked(text, ranges) {
  const cuts = new Set([0, text.length]);
  for (const r of ranges) { cuts.add(Math.max(0, Math.min(text.length, r.start))); cuts.add(Math.max(0, Math.min(text.length, r.end))); }
  const pts = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]; const b = pts[i + 1];
    if (a === b) continue;
    const hits = ranges.filter((r) => r.start <= a && r.end >= b);
    out.push({ text: text.slice(a, b), comments: hits });
  }
  return out;
}

export function makeBox(api) {
  const kind = el('span', { class: 'rp-bkind' });
  const vers = el('div', { class: 'rp-vers' });
  const body = el('div', { class: 'rp-btext' });
  const pin = el('button', { type: 'button', class: 'rp-pin', title: 'Drag onto the time scale or a recording to anchor these words there' }, icon('pin'));
  const badge = el('span', { class: 'rp-badge', hidden: true });
  const at = el('span', { class: 'rp-bat' });
  const node = el('div', { class: 'rp-box' }, el('div', { class: 'rp-bhead' }, kind, vers, at, badge), body, pin);
  pin.addEventListener('pointerdown', (e) => e.stopPropagation());
  let editing = false;
  return {
    el: node, body, pin, vers,
    get editing() { return editing; },
    set editing(v) { editing = v; node.classList.toggle('editing', v); },
    update({ item, pos, selected, fate, comments = [], hiddenLayers = new Set(), time, label }) {
      place(node, pos.x, pos.y, pos.angle);
      node.style.width = `${item.w || (item.kind === 'lyrics' ? 260 : 220)}px`;
      node.className = `rp-box k-${item.kind}${selected ? ' sel' : ''}${pos.anchor ? ' hung' : ''}${editing ? ' editing' : ''}`;
      node.dataset.fate = fate || 'loose';
      node.style.setProperty('--size', `${item.size || (item.kind === 'lyrics' ? 16 : 14)}px`);
      if (item.color) node.style.setProperty('--kc', item.color); else node.style.removeProperty('--kc');
      kind.replaceChildren(icon(item.kind), label);
      at.textContent = time != null ? mmss(time) : '';
      const many = item.versions.length > 1;
      vers.hidden = !many;
      if (many) {
        vers.replaceChildren(...item.versions.map((v, i) => el('button', {
          type: 'button', class: `rp-ver${v.id === item.active ? ' on' : ''}`, title: v.id === item.active ? 'The version in use' : 'Use this version', 'data-version': v.id,
        }, String.fromCharCode(65 + (i % 26)))));
        for (const b of vers.children) b.addEventListener('pointerdown', (e) => e.stopPropagation());
      }
      const visible = comments.filter((c) => !hiddenLayers.has(c.layer));
      badge.hidden = !visible.length;
      badge.replaceChildren(icon('comment'), String(visible.length));
      if (!editing) {
        const ranges = visible.filter((c) => c.at?.version === item.active && c.at.end > c.at.start).map((c) => ({ start: c.at.start, end: c.at.end, id: c.id, text: c.text }));
        const text = item.text || '';
        if (!text.trim()) body.replaceChildren(el('span', { class: 'rp-ph' }, item.kind === 'lyrics' ? 'Double-click to write lyrics' : 'Double-click to write'));
        else body.replaceChildren(...marked(text, ranges).map((r) => (r.comments.length ? el('mark', { title: r.comments.map((c) => c.text).join('\n') }, r.text) : r.text)));
      }
    },
    glow(on) { node.classList.toggle('now', !!on); },
  };
}

// ---- Pictures ----

export function makePicture(api) {
  const img = el('img', { alt: '', draggable: 'false' });
  const cap = el('div', { class: 'rp-pcap' });
  const badge = el('span', { class: 'rp-badge', hidden: true });
  const size = el('div', { class: 'rp-resize', title: 'Drag to resize' });
  const node = el('div', { class: 'rp-pic k-picture' }, img, cap, badge, size);
  let media = null;
  return {
    el: node, size,
    update({ item, selected, fate, comments = [], hiddenLayers = new Set() }) {
      place(node, item.x, item.y, item.angle || 0);
      node.style.width = `${item.w || 220}px`;
      node.classList.toggle('sel', !!selected);
      node.dataset.fate = fate || 'loose';
      img.alt = item.text || 'Picture';
      cap.textContent = item.text || '';
      cap.hidden = !item.text;
      const n = comments.filter((c) => !hiddenLayers.has(c.layer)).length;
      badge.hidden = !n;
      badge.replaceChildren(icon('comment'), String(n));
      if (item.media !== media) { media = item.media; api.mediaUrl(media).then((u) => { if (u) img.src = u; }); }
    },
  };
}
