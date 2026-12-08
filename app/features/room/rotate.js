// The rotate tool: turns the time scale, or the selected recording, box or picture, to any angle,
// including odd ones. A dial sits on the pivot; a bar along the bottom of the canvas holds the
// exact angle, fine nudges, a pivot choice and a shelf of unusual angles.
//
//   Drag the dial's handle    rotate; it clicks onto 15° steps when it passes close to one
//   … with Shift              no clicking at all
//   … with Alt / Option       ten times slower, for tenths of a degree
//   Wheel on the dial         1° a notch (Shift: 0.1°)
//   [ and ]                   −1° / +1°  (Shift: 0.1°, Alt: 15°)
//   Type an angle             any number, e.g. 137.5 or -61.8

import { ui } from 'folio';
import * as G from './geometry.js';
import { icon } from './icons.js';

const { el } = ui;
const NS = 'http://www.w3.org/2000/svg';
const R = 92; // dial radius, screen pixels
const MAGNET = 2.5; // degrees from a 15° step at which the handle clicks onto it

const PRESETS = [
  { a: 0, name: 'Level' },
  { a: 90, name: 'Down' },
  { a: -90, name: 'Up' },
  { a: 12, name: 'Dutch' },
  { a: -7, name: 'Lean' },
  { a: 23.4, name: 'Earth tilt' },
  { a: 61.8, name: 'Golden' },
  { a: 137.5, name: 'Golden angle' },
  { a: -137.5, name: 'Golden, back' },
  { a: 180, name: 'Reversed' },
];

const norm = (a) => { const x = ((a % 360) + 540) % 360 - 180; return Math.round(x * 10) / 10 || 0; };
const wrap = (d) => ((d % 360) + 540) % 360 - 180;
const fmt = (a) => `${Math.round(a * 10) / 10}°`;

export class RotateTool {
  constructor(room) {
    this.room = room;
    this.target = null;
    this.pivotMode = 'start';
    this.wheelTimer = 0;
    this.build();
    document.addEventListener('keydown', (e) => this.key(e));
  }

  build() {
    // The dial
    const svg = document.createElementNS(NS, 'svg');
    const S = R * 2 + 56;
    svg.setAttribute('viewBox', `${-S / 2} ${-S / 2} ${S} ${S}`);
    svg.setAttribute('width', S); svg.setAttribute('height', S);
    const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const face = mk('circle', { r: R, class: 'rt-face' });
    const ticks = mk('g', { class: 'rt-ticks' });
    for (let a = 0; a < 360; a += 5) {
      const major = a % 15 === 0; const big = a % 90 === 0;
      const r1 = R - (big ? 14 : major ? 9 : 4);
      const c = Math.cos((a * Math.PI) / 180); const s = Math.sin((a * Math.PI) / 180);
      ticks.append(mk('line', { x1: c * r1, y1: s * r1, x2: c * R, y2: s * R, class: big ? 'big' : major ? 'maj' : '' }));
      if (big) {
        const t = mk('text', { x: c * (R + 16), y: s * (R + 16) + 4, class: 'rt-num' });
        t.textContent = String(a > 180 ? a - 360 : a);
        ticks.append(t);
      }
    }
    this.arc = mk('path', { class: 'rt-arc' });
    this.ghost = mk('line', { x1: 0, y1: 0, x2: R, y2: 0, class: 'rt-ghost' });
    this.arm = mk('line', { x1: 0, y1: 0, x2: R, y2: 0, class: 'rt-arm' });
    this.handle = mk('circle', { cx: R, cy: 0, r: 11, class: 'rt-handle' });
    const hub = mk('circle', { r: 4, class: 'rt-hub' });
    svg.append(face, ticks, this.arc, this.ghost, this.arm, hub, this.handle);
    this.readout = el('div', { class: 'rt-readout' });
    this.dial = el('div', { class: 'rt-dial', 'aria-hidden': 'true' }, svg, this.readout);
    this.dial.style.setProperty('--S', `${S}px`);
    this.handle.addEventListener('pointerdown', (e) => this.grab(e));
    face.addEventListener('pointerdown', (e) => this.grab(e));
    this.dial.addEventListener('wheel', (e) => this.wheel(e), { passive: false });

    // The bar
    const nudge = (d, label) => el('button', { type: 'button', class: 'rt-n', title: `${d > 0 ? '+' : ''}${d}°`, onclick: () => this.set(this.angle() + d, true) }, label);
    this.input = el('input', { class: 'rt-input', type: 'text', inputmode: 'decimal', 'aria-label': 'Angle in degrees',
      onchange: (e) => { const v = parseFloat(String(e.target.value).replace(',', '.').replace('°', '')); if (Number.isFinite(v)) this.set(v, true); else this.sync(); },
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { this.sync(); e.target.blur(); } e.stopPropagation(); } });
    this.what = el('span', { class: 'rt-what' });
    this.pivots = el('div', { class: 'rt-seg', role: 'group', 'aria-label': 'Turn about' });
    this.match = el('button', { type: 'button', class: 'rt-chip', title: 'Line it up with the time scale', onclick: () => this.set(this.room.room.ruler.angle, true) }, 'Match time scale');
    const presets = el('div', { class: 'rt-presets' }, ...PRESETS.map((p) => el('button', { type: 'button', class: 'rt-chip', title: `${p.name}: ${fmt(norm(p.a))}`, onclick: () => this.set(p.a, true) }, el('b', {}, fmt(norm(p.a))), el('span', {}, p.name))),
      el('button', { type: 'button', class: 'rt-chip', title: 'Any angle at all', onclick: () => this.set(Math.round((Math.random() * 360 - 180) * 10) / 10, true) }, el('b', {}, '?'), el('span', {}, 'Surprise')));
    this.bar = el('div', { class: 'rt-bar', role: 'toolbar', 'aria-label': 'Rotate' },
      el('div', { class: 'rt-row' },
        el('span', { class: 'rt-title' }, icon('rotate'), this.what),
        el('div', { class: 'rt-angle' }, nudge(-15, '−15'), nudge(-1, '−1'), nudge(-0.1, '−0.1'), this.input, nudge(0.1, '+0.1'), nudge(1, '+1'), nudge(15, '+15')),
        this.pivots, this.match,
        el('button', { type: 'button', class: 'rt-done', onclick: () => this.room.setTool('select') }, 'Done')),
      presets);
  }

  // ---- What is being turned ----

  // { kind: 'ruler'|'strip'|'box'|'picture', item, part }
  subject() {
    const r = this.room;
    if (!r.cur || !this.target) return null;
    if (this.target === 'ruler') return r.room.kind === 'unsorted' ? null : { kind: 'ruler' };
    const item = r.m.item(this.target);
    if (!item || item.room !== r.cur.id) return null;
    const part = r.cur.parts.get(item.id);
    return { kind: item.kind === 'memo' ? 'strip' : item.kind === 'picture' ? 'picture' : 'box', item, part };
  }

  // The angle it has now (on the canvas), counting a turn in progress.
  angle() {
    const s = this.subject();
    if (!s) return 0;
    const r = this.room;
    if (s.kind === 'ruler') return r.rulerNow().angle;
    const item = r.view(s.item);
    if (s.kind === 'strip') return G.stripFrame(r.rulerNow(), item).angle;
    if (s.kind === 'picture') return item.angle || 0;
    return s.part?.pos?.angle ?? item.angle ?? 0;
  }

  // The pivot on the canvas, and its distance along the subject from its origin.
  pivot(s = this.subject()) {
    const r = this.room;
    if (!s) return null;
    if (s.kind === 'ruler') {
      const ruler = r.room.ruler;
      const pt = r.player?.state;
      const along = this.pivotMode === 'middle' ? ruler.seconds * ruler.pps / 2
        : this.pivotMode === 'playhead' && pt?.mode === 'song' && pt.roomId === r.cur.id ? Math.min(ruler.seconds, pt.t) * ruler.pps : 0;
      return { local: { x: along, y: 0 } };
    }
    const w = s.part?.el.offsetWidth || 200; const h = s.part?.el.offsetHeight || 60;
    return { local: this.pivotMode === 'start' ? { x: 0, y: 0 } : { x: w / 2, y: h / 2 } };
  }

  // The changes that turn the subject (as stored, not drafted) to absolute angle `a`.
  changesFor(a) {
    const r = this.room;
    const s = this.subject();
    if (!s) return null;
    const { local } = this.pivot(s);
    const turn = (origin, from) => {
      const P = { x: origin.x + G.rotate(local, from).x, y: origin.y + G.rotate(local, from).y };
      const back = G.rotate(local, a);
      return { x: P.x - back.x, y: P.y - back.y };
    };
    const ruler = r.room.ruler;
    if (s.kind === 'ruler') { const o = turn(ruler, ruler.angle); return { angle: a, x: Math.round(o.x * 10) / 10, y: Math.round(o.y * 10) / 10 }; }
    const item = s.item;
    if (s.kind === 'strip') {
      const f = G.stripFrame(ruler, item);
      if (f.onRuler && Math.abs(wrap(a - f.angle)) < 0.05) return null;
      const o = turn(f.origin, f.angle);
      return { at: null, x: Math.round(o.x), y: Math.round(o.y), angle: a };
    }
    if (s.kind === 'picture') { const o = turn({ x: item.x, y: item.y }, item.angle || 0); return { x: Math.round(o.x), y: Math.round(o.y), angle: a }; }
    const recs = new Map(r.m.items(r.cur.id).map((i) => [i.id, i]));
    const at = G.anchorPlace(ruler, item, (x) => recs.get(x));
    const pos = G.boxPlace(ruler, item, (x) => recs.get(x));
    const o = turn(pos, pos.angle);
    if (at) return { angle: norm(a - at.angle), anchor: { ...item.anchor, ...G.offsetFor(at, o) } };
    return { x: Math.round(o.x), y: Math.round(o.y), angle: a };
  }

  // Turns to `a`: as a preview, or kept (one undo step).
  set(a, commit = false) {
    const r = this.room;
    const s = this.subject();
    if (!s) return;
    const ch = this.changesFor(norm(a));
    if (!ch) { r.cur.draft.delete(this.dkey()); r.layout(); this.sync(); return; }
    if (!commit) { r.cur.draft.set(this.dkey(), ch); r.layout(); this.sync(); return; }
    r.cur.draft.delete(this.dkey());
    if (s.kind === 'ruler') r.m.updateRoom(r.cur.id, { ruler: ch });
    else r.m.updateItem(s.item.id, ch);
    this.sync();
  }

  dkey() { return this.target === 'ruler' ? 'ruler' : this.target; }

  // ---- Showing ----

  openFor(target) {
    const r = this.room;
    this.target = target;
    if (!this.subject()) this.target = r.room?.kind === 'unsorted' ? null : 'ruler';
    if (!this.target) { r.toast('Select something to turn.'); return; }
    this.pivotMode = this.target === 'ruler' ? 'start' : 'centre';
    r.stage.append(this.dial, this.bar);
    this.sync();
  }

  close() {
    if (this.target && this.room.cur) { this.room.cur.draft.delete(this.dkey()); }
    this.target = null;
    this.dial.remove(); this.bar.remove();
  }

  get open() { return !!this.target && this.dial.isConnected; }

  // Follows the selection while the tool is open.
  follow(sel) {
    if (!this.open) return;
    const t = sel?.type === 'item' ? sel.id : 'ruler';
    if (t !== this.target) this.openFor(t);
  }

  sync() {
    if (!this.open) return;
    const s = this.subject();
    if (!s) { this.room.setTool('select'); return; }
    const a = this.angle();
    const names = { ruler: 'Time scale', strip: 'Recording', box: s.item?.kind === 'lyrics' ? 'Lyrics' : 'Note', picture: 'Picture' };
    this.what.textContent = names[s.kind];
    if (document.activeElement !== this.input) this.input.value = fmt(a);
    this.readout.textContent = fmt(a);
    const modes = s.kind === 'ruler' ? [['start', 'Start'], ['middle', 'Middle'], ['playhead', 'Playhead']] : [['centre', 'Centre'], ['start', 'Corner']];
    this.pivots.replaceChildren(el('span', {}, 'Turn about'), ...modes.map(([k, label]) => el('button', { type: 'button', class: k === this.pivotMode ? 'on' : '', onclick: () => { this.pivotMode = k; this.sync(); } }, label)));
    this.match.hidden = s.kind === 'ruler';
    this.drawDial(a);
    this.position();
  }

  drawDial(a) {
    const rad = (a * Math.PI) / 180;
    const x = Math.cos(rad) * R; const y = Math.sin(rad) * R;
    this.arm.setAttribute('x2', x); this.arm.setAttribute('y2', y);
    this.handle.setAttribute('cx', x); this.handle.setAttribute('cy', y);
    if (this.drag) {
      const a0 = this.drag.start;
      const r0 = (a0 * Math.PI) / 180;
      this.ghost.setAttribute('x2', Math.cos(r0) * R); this.ghost.setAttribute('y2', Math.sin(r0) * R);
      const d = wrap(a - a0);
      const rr = R * 0.42;
      const large = Math.abs(d) > 180 ? 1 : 0;
      this.arc.setAttribute('d', `M${Math.cos(r0) * rr},${Math.sin(r0) * rr} A${rr},${rr} 0 ${large} ${d >= 0 ? 1 : 0} ${Math.cos(rad) * rr},${Math.sin(rad) * rr}`);
      this.dial.classList.add('turning');
      this.readout.textContent = `${fmt(a)}  (${d >= 0 ? '+' : ''}${fmt(d)})`;
    } else {
      this.arc.setAttribute('d', '');
      this.dial.classList.remove('turning');
    }
  }

  // Puts the dial on the pivot, in screen pixels over the canvas.
  position() {
    if (!this.open) return;
    const r = this.room;
    const s = this.subject();
    if (!s) return;
    const a = this.angle();
    const { local } = this.pivot(s);
    let origin;
    if (s.kind === 'ruler') origin = r.rulerNow();
    else if (s.kind === 'strip') origin = G.stripFrame(r.rulerNow(), r.view(s.item)).origin;
    else if (s.kind === 'picture') { const v = r.view(s.item); origin = { x: v.x, y: v.y }; }
    else origin = s.part?.pos || s.item;
    const off = G.rotate(local, a);
    const p = r.canvas.toScreen({ x: origin.x + off.x, y: origin.y + off.y });
    const box = r.stage.getBoundingClientRect();
    this.centre = p;
    this.dial.style.left = `${p.x - box.left}px`;
    this.dial.style.top = `${p.y - box.top}px`;
  }

  // ---- Turning by hand ----

  grab(e) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const start = this.angle();
    const raw = G.angleTo(this.centre, { x: e.clientX, y: e.clientY });
    this.drag = { start, acc: start, last: raw };
    const node = e.currentTarget;
    node.setPointerCapture?.(e.pointerId);
    const move = (ev) => {
      const now = G.angleTo(this.centre, { x: ev.clientX, y: ev.clientY });
      this.drag.acc += wrap(now - this.drag.last) * (ev.altKey ? 0.1 : 1);
      this.drag.last = now;
      let a = norm(this.drag.acc);
      if (!ev.shiftKey && !ev.altKey) { const s = Math.round(a / 15) * 15; if (Math.abs(a - s) <= MAGNET) a = norm(s); }
      this.drag.now = a;
      this.set(a);
    };
    const up = (ev) => {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      const a = this.drag.now;
      this.drag = null;
      if (a != null && ev.type === 'pointerup') this.set(a, true);
      else this.set(this.angle(), false);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
  }

  wheel(e) {
    e.preventDefault(); e.stopPropagation();
    const step = (e.shiftKey ? 0.1 : 1) * (e.deltaY > 0 ? 1 : -1);
    this.pending = norm((this.pending ?? this.angle()) + step);
    this.set(this.pending);
    clearTimeout(this.wheelTimer);
    this.wheelTimer = setTimeout(() => { const a = this.pending; this.pending = null; this.set(a, true); }, 350);
  }

  key(e) {
    if (!this.open || e.target.matches?.('input, textarea, [contenteditable]')) return;
    if (e.key !== '[' && e.key !== ']' && e.key !== '{' && e.key !== '}') return;
    e.preventDefault();
    const dir = e.key === '[' || e.key === '{' ? -1 : 1;
    const step = e.altKey ? 15 : e.shiftKey ? 0.1 : 1;
    this.set(this.angle() + dir * step, true);
  }
}
