// Turning, as part of the selection tool's transform (E, 2026-12-09: no separate rotate tool).
// Whatever is selected (the time scale, a recording, a box or a picture) gets a small round handle
// on a stalk above it. Drag the handle to turn it about its centre (the time scale about its start).
//
//   Drag the handle      turn; it clicks onto 15° steps when it passes close to one
//   … with Shift         no clicking at all
//   … with Alt / Option  ten times slower, for tenths of a degree
//   Wheel on the handle  1° a notch (Shift: 0.1°)
//   [ and ]              −1° / +1°  (Shift: 0.1°, Alt: 15°)
// Exact angles are typed in the Transform panel.

import { ui } from 'folio';
import * as G from './geometry.js';

const { el } = ui;
const MAGNET = 2.5; // degrees from a 15° step at which the handle clicks onto it

const norm = (a) => { const x = ((a % 360) + 540) % 360 - 180; return Math.round(x * 10) / 10 || 0; };
const wrap = (d) => ((d % 360) + 540) % 360 - 180;
const fmt = (a) => `${Math.round(a * 10) / 10}°`;
const REACH = 30; // the stalk above the selection, screen pixels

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
    this.handle = el('button', { type: 'button', class: 'rt-knob', title: 'Drag to turn (Shift: free, Alt: fine) · [ and ] nudge', 'aria-label': 'Turn' });
    this.readout = el('div', { class: 'rt-readout' });
    this.dial = el('div', { class: 'rt-turn', 'aria-hidden': 'true' }, el('i', { class: 'rt-stalk' }), this.handle, this.readout);
    this.handle.addEventListener('pointerdown', (e) => this.grab(e));
    this.handle.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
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
    if (!this.subject()) { this.close(); return; }
    this.pivotMode = this.target === 'ruler' ? 'start' : 'centre';
    if (!this.dial.isConnected) r.stage.append(this.dial);
    this.sync();
  }

  close() {
    if (this.target && this.room.cur) { this.room.cur.draft.delete(this.dkey()); }
    this.target = null;
    this.dial.remove();
  }

  get open() { return !!this.target && this.dial.isConnected; }

  // Follows the selection: the handle shows on whatever the selection tool has selected.
  follow(sel) {
    const r = this.room;
    const t = r.cur?.tool === 'select' ? (sel?.type === 'item' ? sel.id : sel?.type === 'ruler' ? 'ruler' : null) : null;
    if (!t) { this.close(); return; }
    if (t !== this.target || !this.open) this.openFor(t);
  }

  sync() {
    if (!this.open) return;
    if (!this.subject()) { this.close(); return; }
    const a = this.angle();
    if (this.drag) {
      const d = wrap(a - this.drag.start);
      this.readout.textContent = `${fmt(a)}  (${d >= 0 ? '+' : ''}${fmt(d)})`;
    } else this.readout.textContent = fmt(a);
    this.dial.classList.toggle('turning', !!this.drag);
    this.position();
  }

  // Puts the handle above the selection: on a stalk from the pivot, turned with it.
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
    // How far above the pivot the selection's top edge is, on screen.
    const half = s.kind === 'ruler' ? 26 : ((s.part?.el.offsetHeight || 60) / 2) * (r.canvas.z || 1);
    this.dial.style.left = `${p.x - box.left}px`;
    this.dial.style.top = `${p.y - box.top}px`;
    this.dial.style.setProperty('--a', `${a}deg`);
    this.dial.style.setProperty('--reach', `${Math.round(half + REACH)}px`);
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
      this.sync();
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
