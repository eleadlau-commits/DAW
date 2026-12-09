// Comments on the canvas: each comment is a small card of its own, in its layer's colour, with a
// thread to what it is anchored to (or none when it floats). Drag the card to move it; drag the dot
// at its corner onto anything to anchor it there (a moment of a recording or of the time scale, a
// section, a box, a picture) or onto empty canvas to let it float; double-click to reword it.
// Hidden layers hide their cards. The Comment tool (C) places a new one where you click.
// Shown as pins (the default: a small marker in the layer's colour, the card opens on hover and
// stays open when selected) or as cards; the choice is in the Comment layers panel.

import { ui } from 'folio';
import { drag } from './canvas.js';
import * as G from './geometry.js';
import { mmss } from './objects.js';

const { el } = ui;
const NS = 'http://www.w3.org/2000/svg';
const CARD_W = 190;

// Where on the canvas a comment points: { x, y } or null (floating, or its target is gone).
export function anchorPoint(R, c, ruler, byId) {
  if (c.target === 'room') return null;
  if (c.target === 'ruler') return G.rulerPoint(ruler, c.at?.t || 0);
  if (String(c.target).startsWith('marker:')) {
    const k = R.room.markers.find((x) => `marker:${x.id}` === c.target);
    return k ? G.rulerPoint(ruler, k.t, -26) : null;
  }
  const item = byId.get(c.target);
  const part = R.cur.parts.get(c.target);
  if (!item || !part) return null;
  if (item.kind === 'memo') {
    const f = G.stripFrame(ruler, item);
    const t = c.at?.t != null ? Math.min(c.at.t, Math.max(G.MIN_STRIP_SECONDS, item.seconds || 0)) : Math.max(G.MIN_STRIP_SECONDS, item.seconds || 0) / 2;
    return G.stripPoint(f, t, 0);
  }
  const origin = item.kind === 'picture' ? { x: item.x, y: item.y } : part.pos;
  const angle = item.kind === 'picture' ? item.angle || 0 : part.pos?.angle || 0;
  if (!origin) return null;
  return G.onLine(origin, angle, (part.el.offsetWidth || 200) / 2, c.at?.version ? 0 : (part.el.offsetHeight || 80) / 2);
}

// Draws every comment card; returns the threads (svg paths) for the room's line layer.
export function drawNotes(R, ruler, byId) {
  const c = R.cur;
  const room = R.room;
  const hidden = new Set(room.layers.filter((l) => l.hidden).map((l) => l.id));
  const all = R.m.comments(room.id);
  c.notes ||= new Map();
  const keep = new Set();
  const threads = [];
  const stack = new Map(); // cards without a place of their own fan out beside their anchor
  for (const cm of all) {
    if (hidden.has(cm.layer)) continue;
    const point = anchorPoint(R, cm, ruler, byId);
    const d = c.draft.get(`c:${cm.id}`);
    let at;
    if (d) at = d;
    else if (Number.isFinite(cm.x) && Number.isFinite(cm.y)) at = { x: cm.x, y: cm.y };
    else {
      const base = point || R.centre(0, 0);
      const k = `${Math.round(base.x / 40)}:${Math.round(base.y / 40)}`;
      const n = stack.get(k) || 0; stack.set(k, n + 1);
      at = { x: base.x + 46 + n * 16, y: base.y - 118 - n * 22 };
    }
    let part = c.notes.get(cm.id);
    if (!part) { part = makeNote(); wireNote(R, part, cm.id); c.notes.set(cm.id, part); R.noteLayer.append(part.el); }
    part.at = at;
    const colour = R.m.layerColour(room.id, cm.layer);
    const selected = c.sel?.type === 'comment' && c.sel.id === cm.id;
    const compact = R.commentLook !== 'cards' && !selected;
    part.update({ c: cm, at, colour, selected, floating: !point, compact });
    keep.add(cm.id);
    if (point) {
      const knob = { x: at.x, y: at.y + (compact ? 22 : part.el.offsetHeight || 54) };
      const path = document.createElementNS(NS, 'path');
      const mid = { x: (knob.x + point.x) / 2, y: (knob.y + point.y) / 2 };
      path.setAttribute('d', `M${knob.x},${knob.y} Q${knob.x},${mid.y} ${point.x},${point.y}`);
      path.setAttribute('class', `rp-cthread${c.sel?.id === cm.id ? ' sel' : ''}`);
      path.style.stroke = colour;
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', point.x); dot.setAttribute('cy', point.y); dot.setAttribute('r', 3.5);
      dot.setAttribute('class', 'rp-cknot'); dot.style.fill = colour;
      threads.push(path, dot);
    }
  }
  for (const [id, part] of c.notes) if (!keep.has(id)) { part.el.remove(); c.notes.delete(id); }
  if (c.noteDrag) threads.push(c.noteDrag);
  return threads;
}

function makeNote() {
  const who = el('b');
  const when = el('small');
  const text = el('p', { class: 'rp-ctext' });
  const knob = el('span', { class: 'rp-cknob', title: 'Drag onto anything to anchor this comment to it' });
  const pin = el('span', { class: 'rp-cpin', 'aria-hidden': 'true' });
  const node = el('div', { class: 'rp-cm' }, pin, el('div', { class: 'rp-cbody', style: `width:${CARD_W}px` }, el('div', { class: 'rp-cmeta' }, who, when), text), knob);
  return {
    el: node, knob, text,
    update({ c, at, colour, selected, floating, compact }) {
      node.style.transform = `translate(${at.x}px, ${at.y}px)`;
      node.style.setProperty('--lc', colour);
      node.classList.toggle('sel', !!selected);
      node.classList.toggle('floating', !!floating);
      node.classList.toggle('compact', !!compact);
      pin.textContent = (c.by || 'You').trim().charAt(0).toUpperCase();
      node.dataset.id = c.id;
      who.textContent = c.by || 'You';
      when.textContent = c.at?.t != null ? mmss(c.at.t) : '';
      if (document.activeElement !== text) text.textContent = c.text;
    },
  };
}

function wireNote(R, part, id) {
  const m = R.m;
  part.el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || R.cur.tool === 'hand' || R.spaceDown || e.target === part.knob || part.text.isContentEditable) return;
    const start = { ...part.at };
    drag(R.canvas, e, {
      onMove: (p, { dx, dy }) => { R.cur.draft.set(`c:${id}`, { x: start.x + dx, y: start.y + dy }); R.layout(); },
      onEnd: (p, { moved, dx, dy, cancelled }) => {
        R.cur.draft.delete(`c:${id}`);
        if (moved && !cancelled) m.updateComment(id, { x: start.x + dx, y: start.y + dy });
        else R.select({ type: 'comment', id });
        R.layout();
      },
    });
  });
  part.el.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    const t = part.text;
    t.contentEditable = 'true'; t.focus();
    document.getSelection()?.selectAllChildren(t);
    const done = (keep) => { t.contentEditable = 'false'; t.removeEventListener('keydown', key); t.removeEventListener('blur', blur); if (keep && t.textContent.trim()) m.updateComment(id, { text: t.textContent }); else R.layout(); };
    const key = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); t.blur(); } if (ev.key === 'Escape') { done(false); } };
    const blur = () => done(true);
    t.addEventListener('keydown', key); t.addEventListener('blur', blur);
  });
  // Re-anchoring: drag the dot onto anything.
  part.knob.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const line = document.createElementNS(NS, 'path');
    line.setAttribute('class', 'rp-cthread live');
    const from = () => ({ x: part.at.x, y: part.at.y + (part.el.classList.contains('compact') ? 22 : part.el.offsetHeight) });
    drag(R.canvas, e, {
      slop: 2,
      onStart: () => { R.cur.noteDrag = line; R.stage.classList.add('pinning'); },
      onMove: (p, { e: ev }) => {
        const f = from();
        line.setAttribute('d', `M${f.x},${f.y} L${p.x},${p.y}`);
        R.hoverTarget?.(null);
        const hit = targetAt(R, ev.clientX, ev.clientY);
        line.classList.toggle('none', hit.target === 'room');
        R.lines.append(line);
      },
      onEnd: (p, { moved, e: ev }) => {
        R.cur.noteDrag = null; R.stage.classList.remove('pinning');
        line.remove();
        if (!moved) { R.select({ type: 'comment', id }); return; }
        const hit = targetAt(R, ev.clientX, ev.clientY);
        m.updateComment(id, { target: hit.target, at: hit.at });
        R.toast(hit.target === 'room' ? 'Floating free.' : `Anchored to ${hit.label}.`);
        R.select({ type: 'comment', id });
      },
    });
  });
}

// What is under a screen point, as a comment target: { target, at, label }.
export function targetAt(R, cx, cy) {
  const room = R.room;
  const ruler = R.rulerNow();
  const p = R.canvas.toCanvas(cx, cy);
  const under = document.elementsFromPoint(cx, cy).filter((n) => R.stage.contains(n) && !n.closest('.rp-cm'));
  for (const n of under) {
    const flag = n.closest('.rp-mark');
    if (flag) { const k = room.markers.find((x) => x.id === flag.dataset.marker); if (k) return { target: `marker:${k.id}`, at: null, label: `the section ${k.name}` }; }
    const obj = n.closest('[data-id]');
    if (obj && !obj.classList.contains('rp-cm')) {
      const item = R.m.item(obj.dataset.id);
      if (!item) continue;
      if (item.kind === 'memo') {
        const f = G.stripFrame(ruler, item);
        const t = Math.max(0, Math.min(item.seconds || 0, G.project(f.origin, f.angle, p).along / f.pps));
        return { target: item.id, at: item.media ? { t: Math.round(t * 100) / 100, take: item.active } : null, label: `"${R.m.headline(item, 24)}" at ${mmss(t)}` };
      }
      return { target: item.id, at: null, label: `"${R.m.headline(item, 24)}"` };
    }
    if (n.closest('.rp-ruler') && room.kind !== 'unsorted') {
      const t = Math.max(0, Math.min(ruler.seconds, G.rulerTime(ruler, p).t));
      return { target: 'ruler', at: { t: Math.round(t * 4) / 4 }, label: `the time scale at ${mmss(t)}` };
    }
  }
  return { target: 'room', at: null, label: 'the canvas' };
}

// The Comment tool: click anywhere to write a comment there, anchored to what was clicked.
export function placeComment(R, e) {
  const hit = targetAt(R, e.clientX, e.clientY);
  const p = R.canvas.toCanvas(e.clientX, e.clientY);
  const at = hit.target === 'room' ? { x: p.x, y: p.y } : { x: p.x + 30, y: p.y - 110 };
  const ta = el('textarea', { class: 'rp-cedit', rows: '3', placeholder: `Comment on ${hit.label}…`, 'aria-label': 'New comment' });
  const box = el('div', { class: 'rp-cm editing', style: `width:${CARD_W + 22}px; transform: translate(${at.x}px, ${at.y}px); --lc:${R.m.layerColour(R.cur.id, R.m.currentLayer(R.cur.id)?.id)}` }, ta);
  R.noteLayer.append(box);
  ta.focus();
  let done = false;
  const finish = (keep) => {
    if (done) return; done = true;
    box.remove();
    const text = ta.value.trim();
    if (keep && text) {
      const c = R.m.addComment(R.cur.id, { target: hit.target, at: hit.at, text, x: at.x, y: at.y });
      if (c) R.select({ type: 'comment', id: c.id });
    }
  };
  ta.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); finish(true); } if (ev.key === 'Escape') finish(false); });
  ta.addEventListener('blur', () => finish(true));
  ta.addEventListener('pointerdown', (ev) => ev.stopPropagation());
}

// Where a comment written in the Comments dock goes: on the selection, beside it on the canvas.
export function commentHere(R) {
  const m = R.m;
  const room = R.room;
  const sel = R.cur.sel;
  const ruler = R.rulerNow();
  const byId = new Map(m.items(room.id).map((i) => [i.id, R.view(i)]));
  const beside = (c) => { const p = anchorPoint(R, c, ruler, byId) || R.centre(0, 0); return { x: p.x + 46, y: p.y - 118 }; };
  let c;
  if (sel?.type === 'item') {
    const item = m.item(sel.id);
    if (item?.kind === 'memo') {
      const s = R.player?.state;
      const t = s?.mode === 'rec' && s.itemId === item.id ? s.t : R.cur.recT?.id === item.id ? R.cur.recT.t : null;
      c = { target: item.id, at: t != null && item.media ? { t: Math.round(t * 100) / 100, take: item.active } : null };
      c.label = t != null ? `"${m.headline(item, 22)}" at ${mmss(t)}` : `"${m.headline(item, 22)}"`;
    } else if (item) {
      const w = R.cur.wordSel;
      c = { target: item.id, at: w?.id === item.id && w.version === item.active ? { version: w.version, start: w.start, end: w.end } : null };
      c.label = c.at ? `the words "${(item.text || '').slice(w.start, w.end).slice(0, 24)}"` : `"${m.headline(item, 22)}"`;
    }
  } else if (sel?.type === 'marker') {
    const k = room.markers.find((x) => x.id === sel.id);
    if (k) c = { target: `marker:${k.id}`, at: null, label: `the section ${k.name}` };
  } else if (sel?.type === 'ruler' && room.kind !== 'unsorted') {
    const s = R.player?.state;
    const t = s?.mode === 'song' && s.roomId === room.id ? s.t : 0;
    c = { target: 'ruler', at: { t: Math.round(t * 4) / 4 }, label: `the time scale at ${mmss(t)}` };
  }
  if (!c) { const p = R.centre(-90, -40); return { target: 'room', at: null, x: p.x, y: p.y, label: 'the canvas (floating)' }; }
  return { ...c, ...beside(c) };
}
