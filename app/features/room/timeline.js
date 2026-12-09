// The Timeline panel (docked along the bottom by default): the song laid flat on one line of time,
// whatever angle its time scale has on the canvas. Rows: sections (drag a block to move where it
// starts, double-click the row to add one), recordings on the time scale (drag to move them in
// time), words hung on the song (drag a tick on the time scale row to re-time it), and comments.
// Click the ruler to put the playhead there.

import { ui } from 'folio';
import { mmss } from './objects.js';
import { tickStep } from './geometry.js';

const { el } = ui;
const LABEL = 92;

export function timelinePanel(R, body) {
  const m = R.m;
  const room = R.room;
  if (room.kind === 'unsorted') return el('p', { class: 'pn-note pn-pad' }, 'Unsorted has no song time. Send ideas to a song to place them in time.');
  const len = room.ruler.seconds;
  const width = Math.max(320, (body?.clientWidth || 800) - LABEL - 16);
  const pps = width / len;
  const x = (t) => `${(t * pps).toFixed(1)}px`;
  const items = m.items(room.id).filter((i) => !i.binned);
  const sel = R.cur.sel;

  // Ruler
  const step = tickStep(pps);
  const ticks = [];
  for (let t = 0; t <= len + 1e-6; t += step) ticks.push(el('i', { class: 'tl-tick', style: `left:${x(t)}` }, el('small', {}, mmss(t))));
  const head = el('i', { class: 'tl-head', hidden: true });
  const ruler = el('div', { class: 'tl-ruler', title: 'Click to put the playhead here' }, ticks, head);
  ruler.addEventListener('pointerdown', (e) => { const r = ruler.getBoundingClientRect(); R.player?.cueSong(room.id, Math.max(0, Math.min(len, (e.clientX - r.left) / pps))); R.select({ type: 'ruler' }); });

  // Sections
  const secs = el('div', { class: 'tl-lane tl-secs', title: 'Double-click to add a section here' });
  room.markers.forEach((k, i) => {
    const end = room.markers[i + 1]?.t ?? len;
    const b = el('div', { class: `tl-sec${sel?.type === 'marker' && sel.id === k.id ? ' on' : ''}`, style: `left:${x(k.t)};width:${x(Math.max(0.5, end - k.t))}`, title: `${k.name} from ${mmss(k.t)}: drag to move` }, el('span', {}, k.name));
    drag(b, (dx) => { b.style.left = `${Math.max(0, k.t * pps + dx)}px`; }, (dx, moved) => {
      if (moved) m.updateMarker(room.id, k.id, { t: Math.max(0, Math.round((k.t + dx / pps) * 4) / 4) });
      else R.select({ type: 'marker', id: k.id });
    });
    secs.append(b);
  });
  secs.addEventListener('dblclick', (e) => {
    if (e.target !== secs) return;
    const r = secs.getBoundingClientRect(); const t = Math.round(((e.clientX - r.left) / pps) * 4) / 4;
    const k = m.addMarker(room.id, t, R.nextSectionName(t)); if (k) R.select({ type: 'marker', id: k.id });
  });

  // Recordings on the time scale
  const strips = items.filter((i) => i.kind === 'memo' && i.at != null);
  const lanes = Math.max(1, ...strips.map((s) => (s.lane || 0) + 1));
  const recs = el('div', { class: 'tl-lane tl-recs', style: `--lanes:${lanes}` });
  for (const s of strips) {
    const b = el('div', { class: `tl-rec${sel?.id === s.id ? ' on' : ''}`, style: `left:${x(s.at)};width:${x(Math.max(1, s.seconds || 3))};top:${(s.lane || 0) * 18}px`, title: `${m.headline(s, 30)} at ${mmss(s.at)}: drag to move in time` }, el('span', {}, m.headline(s, 30)));
    drag(b, (dx) => { b.style.left = `${Math.max(0, s.at * pps + dx)}px`; }, (dx, moved) => {
      if (moved) m.updateItem(s.id, { at: Math.max(0, Math.round((s.at + dx / pps) * 4) / 4) });
      else { R.select({ type: 'item', id: s.id }); R.reveal(s.id); }
    });
    recs.append(b);
  }

  // Words hung on the song (on the time scale, or on a recording that is on it)
  const words = el('div', { class: 'tl-lane tl-words' });
  for (const i of items.filter((w) => w.anchor)) {
    const t = m.anchorTime(i);
    if (t == null) continue;
    const onRuler = i.anchor.to === 'ruler';
    const tick = el('button', { type: 'button', class: `tl-word k-${i.kind}${sel?.id === i.id ? ' on' : ''}${onRuler ? '' : ' on-rec'}`, style: `left:${x(t)}`, title: `${m.headline(i, 40)} at ${mmss(t)}${onRuler ? ': drag to re-time' : ' (moves with its recording)'}` }, el('span', {}, m.headline(i, 18)));
    drag(tick, (dx) => { if (onRuler) tick.style.left = `${Math.max(0, t * pps + dx)}px`; }, (dx, moved) => {
      if (moved && onRuler) m.setAnchor(i.id, { ...i.anchor, t: Math.max(0, Math.round((i.anchor.t + dx / pps) * 10) / 10) });
      else { R.select({ type: 'item', id: i.id }); R.reveal(i.id); }
    });
    words.append(tick);
  }

  // Comments with a moment in the song
  const notes = el('div', { class: 'tl-lane tl-notes' });
  for (const c of m.comments(room.id)) {
    let t = null;
    if (c.target === 'ruler') t = c.at?.t ?? 0;
    else if (String(c.target).startsWith('marker:')) t = room.markers.find((k) => `marker:${k.id}` === c.target)?.t ?? null;
    else { const it = m.item(c.target); if (it?.kind === 'memo' && it.at != null) t = it.at + (c.at?.t ?? 0); else if (it) t = m.anchorTime(it); }
    if (t == null) continue;
    const hidden = room.layers.find((l) => l.id === c.layer)?.hidden;
    notes.append(el('button', { type: 'button', class: `tl-note${hidden ? ' off' : ''}${sel?.id === c.id ? ' on' : ''}`, style: `left:${x(t)};--lc:${m.layerColour(room.id, c.layer)}`, title: `${c.by || 'You'}: ${c.text}`,
      onclick: () => { R.select({ type: 'comment', id: c.id }); R.revealComment(c.id); } }));
  }

  const row = (label, lane) => el('div', { class: 'tl-row' }, el('span', { class: 'tl-label' }, label), lane);
  const node = el('div', { class: 'tl', style: `--tl-w:${width}px` },
    row('', ruler), row('Sections', secs), row('Recordings', recs), row('Words', words), row('Comments', notes));
  R.timelineHead = (t) => { if (!head.isConnected) return; head.hidden = t == null; if (t != null) head.style.left = x(Math.min(len, t)); };
  const s = R.player?.state;
  R.timelineHead(s?.mode === 'song' && s.roomId === room.id ? s.t : null);
  return node;
}

// Horizontal drag in screen pixels: onMove(dx) while moving, onEnd(dx, moved).
function drag(node, onMove, onEnd) {
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    node.setPointerCapture(e.pointerId);
    const sx = e.clientX; let moved = false;
    const mv = (ev) => { const dx = ev.clientX - sx; if (!moved && Math.abs(dx) < 3) return; moved = true; onMove(dx); };
    const up = (ev) => { node.removeEventListener('pointermove', mv); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); onEnd(ev.clientX - sx, moved && ev.type === 'pointerup'); };
    node.addEventListener('pointermove', mv); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  });
}
