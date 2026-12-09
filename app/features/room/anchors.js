// The Anchors panel: what hangs on what, and at which moment.
//   - For lyrics or a note: what it hangs on (nothing, the time scale, or a recording), the exact
//     moment (typed, nudged, set from the playhead, or scrubbed on a strip of the target), its
//     offset from that moment, and whether it turns with what it hangs on or stays level.
//   - For a recording or the time scale: everything hung on it, by time.
//   - Always: every anchor in the room, and tools that move many at once (shift everything after a
//     moment, snap hung words to the nearest section).

import { ui } from 'folio';
import { section, row, btn, parseTime, clip } from './panel.js';
import { anchorLabel } from './comments.js';

const { el } = ui;
const fmt = (t) => { const s = Math.max(0, t || 0); const m = Math.floor(s / 60); const r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; };
const seg = (choices, current, set, label) => el('div', { class: 'ap-seg', role: 'radiogroup', 'aria-label': label },
  choices.map(([v, text]) => el('button', { type: 'button', role: 'radio', class: current === v ? 'on' : '', 'aria-checked': String(current === v), onclick: () => set(v) }, text)));

export function anchorsPanel(R) {
  const m = R.m;
  const room = R.room;
  const sel = R.cur.sel;
  const item = sel?.type === 'item' ? m.item(sel.id) : null;
  const out = [];
  if (item && (item.kind === 'lyrics' || item.kind === 'words')) out.push(...hangParts(R, item));
  else if (item?.kind === 'memo') out.push(section('Hung on this recording', hungList(R, (i) => i.anchor?.to === item.id), commentsOn(R, item.id)));
  else if (item?.kind === 'picture') out.push(el('p', { class: 'pn-note pn-pad' }, 'Pictures sit freely. Comments can anchor to them (Comments dock).'), commentsOn(R, item.id));
  else if (sel?.type === 'comment') { const c = m.comment(sel.id); if (c) out.push(section('This comment', el('p', { class: 'pn-note' }, anchorLabel(R, c)), el('small', { class: 'pn-hint' }, 'Drag the dot at its corner onto anything to re-anchor it.'))); }
  else if (room.kind !== 'unsorted') {
    const k = sel?.type === 'marker' ? room.markers.find((x) => x.id === sel.id) : null;
    const next = k ? room.markers.find((x) => x.t > k.t)?.t ?? Infinity : Infinity;
    out.push(section(k ? `Hung in ${k.name}` : 'Hung on the time scale', hungList(R, (i) => i.anchor?.to === 'ruler' && (!k || (i.anchor.t >= k.t && i.anchor.t < next)))));
  }
  if (room.kind !== 'unsorted') out.push(allAnchors(R), tools(R, item));
  return out;
}

// ---- One box ----

function hangParts(R, item) {
  const m = R.m;
  const room = R.room;
  const a = item.anchor;
  const recs = m.items(room.id).filter((i) => i.kind === 'memo' && !i.binned);
  const s = R.player?.state;
  const playhead = (to) => (to === 'ruler' ? (s?.mode === 'song' && s.roomId === room.id ? s.t : 0) : (s?.mode === 'rec' && s.itemId === to ? s.t : R.cur.recT?.id === to ? R.cur.recT.t : 0));
  const set = (changes) => m.setAnchor(item.id, { ...a, ...changes });
  const target = el('select', { class: 'pn-input', 'aria-label': 'Hangs on',
    onchange: (e) => {
      const to = e.target.value;
      if (!to) { letGo(R, item); return; }
      if (room.kind === 'unsorted' && to === 'ruler') return;
      m.setAnchor(item.id, { to, t: Math.round(playhead(to) * 100) / 100, dx: a?.dx ?? -40, dy: a?.dy ?? -110 });
    } },
  el('option', { value: '', selected: !a }, 'Nothing: free on the canvas'),
  room.kind !== 'unsorted' ? el('option', { value: 'ruler', selected: a?.to === 'ruler' }, 'The time scale (the song)') : null,
  recs.map((r) => el('option', { value: r.id, selected: a?.to === r.id }, `Recording: ${m.headline(r, 30)}`)));
  const out = [section('Hangs on', target)];
  if (!a) {
    out.push(el('p', { class: 'pn-note pn-pad' }, 'Choose what it hangs on above, or drag its pin onto the time scale or a recording.'));
    return out;
  }
  const rec = a.to === 'ruler' ? null : m.item(a.to);
  const length = a.to === 'ruler' ? room.ruler.seconds : Math.max(3, rec?.seconds || 3);
  const time = el('input', { class: 'tf-in an-time', value: fmt(a.t), 'aria-label': 'Moment', inputmode: 'decimal' });
  time.addEventListener('change', () => { const t = parseTime(time.value, true); if (t != null) set({ t: Math.min(length, t) }); else time.value = fmt(a.t); });
  // Arrow keys nudge it, like every number cell: 0.1 s, Shift 1 s. (No separate nudge buttons.)
  time.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') time.blur();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 1 : 0.1);
      set({ t: Math.max(0, Math.min(length, Math.round((a.t + d) * 100) / 100)) });
    }
  });
  time.title = 'Arrow keys nudge it by 0.1 s (Shift: 1 s)';
  const sec = a.to === 'ruler' ? m.sectionAt(room, a.t) : null;
  out.push(section('Moment',
    el('div', { class: 'an-timebar' }, el('label', { class: 'tf-cell an-cell' }, el('span', {}, 'At'), time)),
    scrub(R, a, rec, length, (t) => set({ t })),
    el('p', { class: 'pn-note' }, a.to === 'ruler' ? `On the song at ${fmt(a.t)}${sec ? `, in ${sec.name}` : ''}.` : `On "${m.headline(rec, 26)}" at ${fmt(a.t)}${rec?.at != null ? ` (song ${fmt(rec.at + a.t)})` : ''}. It moves with the recording.`),
    row(btn('Set to the playhead', () => set({ t: Math.round(Math.min(length, playhead(a.to)) * 100) / 100 }), { ic: 'marker' }),
      btn('Play from here', () => (a.to === 'ruler' ? R.player?.playSong(room.id, a.t) : R.player?.playRecording(a.to, a.t)), { ic: 'play' }))));
  const off = (label, key) => {
    const input = el('input', { class: 'tf-in', value: String(Math.round(a[key])), 'aria-label': label });
    input.addEventListener('change', () => { const v = parseFloat(input.value); if (Number.isFinite(v)) set({ [key]: Math.round(v) }); });
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set({ [key]: Math.round(a[key] + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)) }); } });
    return el('label', { class: 'tf-cell' }, el('span', {}, label), input);
  };
  out.push(section('Offset from the moment', el('div', { class: 'tf-grid' }, off('↔', 'dx'), off('↕', 'dy')),
    el('small', { class: 'pn-hint' }, 'Measured along and across what it hangs on. Dragging the box on the canvas sets it too.')));
  out.push(section('Turning', seg([['turn', 'Turns with it'], ['level', 'Stays level']], a.level ? 'level' : 'turn', (v) => set({ level: v === 'level' }), 'Turning')));
  out.push(section(null, row(btn('Let go', () => letGo(R, item), { ic: 'unpin', title: 'Free it on the canvas where it is' }))));
  return out;
}

function letGo(R, item) {
  const pos = R.cur.parts.get(item.id)?.pos;
  R.m.setAnchor(item.id, null);
  if (pos) R.m.updateItem(item.id, { x: Math.round(pos.x), y: Math.round(pos.y), angle: Math.round(pos.angle * 10) / 10 });
}

// A strip of what it hangs on (the recording's waveform, or the song's sections); click or drag
// on it to choose the moment.
function scrub(R, a, rec, length, set) {
  const room = R.room;
  const bar = el('div', { class: 'an-scrub', title: 'Click or drag to choose the moment' });
  const mark = el('i', { class: 'an-mark', style: `left:${(a.t / length) * 100}%` });
  if (rec?.media && R.player?.peaks) {
    const cv = el('canvas', { class: 'an-wave' });
    bar.append(cv);
    R.player.peaks(rec.media, 120).then((p) => {
      if (!p || !cv.isConnected) return;
      const W = cv.clientWidth || 240; const H = 34; const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr;
      const g = cv.getContext('2d'); g.scale(dpr, dpr);
      g.fillStyle = getComputedStyle(cv).color;
      const bw = W / p.length;
      p.forEach((v, i) => { const h = Math.max(1, v * (H - 6)); g.fillRect(i * bw, (H - h) / 2, Math.max(1, bw - 1), h); });
    });
  } else if (!rec) {
    for (const [i, k] of room.markers.entries()) {
      const end = room.markers[i + 1]?.t ?? length;
      bar.append(el('span', { class: 'an-sec', style: `left:${(k.t / length) * 100}%;width:${((end - k.t) / length) * 100}%` }, k.name));
    }
  }
  bar.append(mark);
  const at = (e) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(length, ((e.clientX - r.left) / r.width) * length)); };
  bar.addEventListener('pointerdown', (e) => {
    e.preventDefault(); bar.setPointerCapture(e.pointerId);
    let t = at(e);
    const show = () => { mark.style.left = `${(t / length) * 100}%`; };
    show();
    const mv = (ev) => { t = at(ev); show(); };
    const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); set(Math.round(t * 10) / 10); };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
  });
  return bar;
}

// ---- Lists ----

function hungList(R, test) {
  const m = R.m;
  const room = R.room;
  const hung = m.items(room.id).filter(test).sort((x, y) => (m.anchorTime(x) ?? x.anchor.t) - (m.anchorTime(y) ?? y.anchor.t));
  if (!hung.length) return el('p', { class: 'pn-note' }, 'Nothing hangs here yet.');
  return el('div', { class: 'an-list' }, hung.map((i) => el('button', { type: 'button', class: `an-row k-${i.kind}`, onclick: () => { R.select({ type: 'item', id: i.id }); R.reveal(i.id); } },
    el('b', {}, fmt(i.anchor.t)), el('span', {}, m.headline(i, 34)), i.anchor.level ? el('small', {}, 'level') : null)));
}

function commentsOn(R, target) {
  const n = R.m.comments(R.room.id).filter((c) => c.target === target).length;
  return n ? el('small', { class: 'pn-hint an-pad' }, `${n} comment${n > 1 ? 's' : ''} anchored here (Comments dock).`) : null;
}

function allAnchors(R) {
  const m = R.m;
  const room = R.room;
  const hung = m.items(room.id).filter((i) => i.anchor).sort((x, y) => (m.anchorTime(x) ?? 1e9) - (m.anchorTime(y) ?? 1e9));
  const sel = R.cur.sel;
  return section(`All anchors${hung.length ? ` · ${hung.length}` : ''}`,
    hung.length ? el('div', { class: 'an-table' },
      el('div', { class: 'an-th' }, el('span', {}, 'Song'), el('span', {}, 'What'), el('span', {}, 'On')),
      hung.map((i) => {
        const song = m.anchorTime(i);
        const on = i.anchor.to === 'ruler' ? 'Time scale' : clip(m.headline(m.item(i.anchor.to), 16), 16);
        return el('button', { type: 'button', class: `an-tr${sel?.id === i.id ? ' on' : ''}`, onclick: () => { R.select({ type: 'item', id: i.id }); R.reveal(i.id); } },
          el('b', {}, song != null ? fmt(song) : '–'), el('span', {}, m.headline(i, 26)), el('small', {}, on));
      }))
      : el('p', { class: 'pn-note' }, 'Nothing is hung yet. Drag a box\'s pin onto the time scale or a recording.'));
}

function tools(R, item) {
  const m = R.m;
  const room = R.room;
  const from = el('input', { class: 'tf-in', value: '0:00.0', 'aria-label': 'From' });
  const by = el('input', { class: 'tf-in', value: '+1', 'aria-label': 'By (seconds)' });
  for (const i of [from, by]) i.addEventListener('keydown', (e) => e.stopPropagation());
  const what = { markers: el('input', { type: 'checkbox', checked: true }), recordings: el('input', { type: 'checkbox', checked: true }) };
  const shift = () => {
    const f = parseTime(from.value, true); const d = parseFloat(by.value);
    if (f == null || !Number.isFinite(d) || !d) { R.toast('Type a moment, like 0:42, and a number of seconds, like +2 or -1.5.'); return; }
    const n = m.shiftAfter(room.id, f, d, { anchors: true, markers: what.markers.checked, recordings: what.recordings.checked });
    R.toast(n ? `Moved ${n} thing${n > 1 ? 's' : ''} by ${d > 0 ? '+' : ''}${d} s. Ctrl+Z puts them back.` : 'Nothing is at or after that moment.');
  };
  const hungWords = item?.anchor?.to === 'ruler';
  return section('Move many at once',
    el('div', { class: 'tf-grid' }, el('label', { class: 'tf-cell' }, el('span', {}, 'From'), from), el('label', { class: 'tf-cell' }, el('span', {}, 'By s'), by)),
    el('div', { class: 'an-checks' }, el('label', {}, what.markers, 'Sections too'), el('label', {}, what.recordings, 'Recordings too')),
    row(btn('Shift everything after', shift, { ic: 'move', title: 'Words hung on the time scale (and sections and recordings, if ticked) at or after the moment move by that many seconds' })),
    row(btn(hungWords ? 'Snap this to the nearest section' : 'Snap hung words to sections', () => {
      const n = m.snapToSections(room.id, hungWords ? [item.id] : null);
      R.toast(n ? `Snapped ${n}.` : 'Nothing is within 4 seconds of a section start.');
    }, { ic: 'marker' })));
}
