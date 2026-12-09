// The Transform panel: where the selection sits and how it is turned, as numbers you can type
// (X, Y, width, angle), like an editor's Transform panel. Recordings on the time scale are placed
// in time (starts at, lane) instead of x and y; hung boxes follow what they hang on.

import { ui } from 'folio';
import { mmss } from './objects.js';
import { section, row, btn, place } from './panel.js';

const { el } = ui;

// One number cell: a short label (X, Y, W, °) and a field. Arrow keys nudge (Shift ×10), as in
// an editor; Enter or leaving the field applies it.
function cell(label, value, apply, { unit = '', step = 1, disabled = false, title = '' } = {}) {
  const input = el('input', { class: 'tf-in', value: disabled ? '–' : `${round(value)}${unit}`, disabled, 'aria-label': title || label, inputmode: 'decimal' });
  const read = () => { const v = parseFloat(String(input.value).replace(',', '.')); return Number.isFinite(v) ? v : null; };
  input.addEventListener('change', () => { const v = read(); if (v != null) apply(v); else input.value = `${round(value)}${unit}`; });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') input.blur();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const v = (read() ?? value) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
      input.value = `${round(v)}${unit}`; apply(v);
    }
  });
  return el('label', { class: `tf-cell${disabled ? ' off' : ''}`, title: title || null }, el('span', {}, label), input);
}
const round = (v) => Math.round(v * 10) / 10;
const grid = (...cells) => el('div', { class: 'tf-grid' }, ...cells);

export function transformPanel(R) {
  const m = R.m;
  const room = R.room;
  const sel = R.cur.sel;
  const id = room.id;
  const turn = (angle, set) => el('div', { class: 'tf-turns' },
    btn('', () => set(angle - 90), { ic: 'rotate', cls: 'tf-ccw', title: 'Turn 90° left' }),
    btn('', () => set(angle + 90), { ic: 'rotate', title: 'Turn 90° right' }),
    btn('Level', () => set(0), { title: 'Back to 0°' }),
    btn('Rotate tool', () => R.setTool('rotate'), { ic: 'rotate', title: 'Turn it by hand to any angle (R)' }));

  if (sel?.type === 'item') {
    const item = m.item(sel.id);
    if (!item) return null;
    const part = R.cur.parts.get(item.id);
    const angle = part?.pos?.angle ?? item.angle ?? 0;
    const setAngle = (a) => m.updateItem(item.id, { angle: Math.round(((a % 360) + 540) % 360 * 10) / 10 - 180 });
    const out = [];
    if (item.kind === 'memo' && item.at != null) {
      out.push(section('On the time scale',
        grid(cell('At', item.at, (t) => m.updateItem(item.id, { at: Math.max(0, Math.round(t * 4) / 4) }), { unit: 's', step: 0.25, title: 'Starts at (seconds)' }),
          cell('Lane', item.lane + 1, (v) => m.updateItem(item.id, { lane: Math.max(0, Math.min(6, Math.round(v) - 1)) }), { title: 'Lane under the time scale' })),
        el('p', { class: 'pn-note' }, `Starts at ${mmss(item.at)}${m.sectionAt(room, item.at) ? `, in ${m.sectionAt(room, item.at).name}` : ''}. It turns with the time scale.`),
        row(btn('Take off the time scale', () => { const pos = place(R, item); m.updateItem(item.id, { at: null, x: pos.x, y: pos.y + 140, angle: room.ruler.angle }); }, { ic: 'unpin' }))));
      return out;
    }
    if (item.anchor && item.kind !== 'memo' && item.kind !== 'picture') {
      const p = part?.pos || { x: item.x, y: item.y };
      out.push(section('Position', grid(cell('X', p.x, () => {}, { disabled: true }), cell('Y', p.y, () => {}, { disabled: true }),
        cell('W', item.w || (item.kind === 'lyrics' ? 260 : 220), (w) => m.updateItem(item.id, { w: Math.max(120, Math.min(640, Math.round(w))) }), { title: 'Width' }),
        cell('°', angle, () => {}, { disabled: true })),
      el('p', { class: 'pn-note' }, 'Hung on a moment: it moves and turns with what it hangs on. Let go of it in Properties to place it freely.')));
      return out;
    }
    const wMax = item.kind === 'picture' ? 900 : 640;
    const defW = item.kind === 'lyrics' ? 260 : 220;
    out.push(section('Position',
      grid(cell('X', item.x, (x) => m.updateItem(item.id, { x: Math.round(x) })), cell('Y', item.y, (y) => m.updateItem(item.id, { y: Math.round(y) })),
        item.kind === 'memo' ? cell('Len', item.seconds || 0, () => {}, { disabled: true, title: 'Length comes from the recording' })
          : cell('W', item.w || defW, (w) => m.updateItem(item.id, { w: Math.max(120, Math.min(wMax, Math.round(w))) }), { title: 'Width', step: 10 }),
        cell('°', angle, setAngle, { unit: '°', title: 'Angle' }))));
    out.push(section('Rotate', turn(angle, setAngle)));
    if (item.kind === 'memo') {
      const s = R.player?.state;
      out.push(section('Time scale', el('p', { class: 'pn-note' }, 'Free on the canvas: it doesn\'t play with the song.'),
        row(btn('Put on the time scale at the playhead', () => { const t = s?.mode === 'song' && s.roomId === room.id ? s.t : 0; const at = Math.round(t * 4) / 4; m.updateItem(item.id, { at, lane: R.freeLane(at, item.seconds || 3) }); }, { ic: 'pin' }))));
    }
    return out;
  }

  if (sel?.type === 'marker') {
    const k = room.markers.find((x) => x.id === sel.id);
    if (!k) return null;
    return [section('Position', grid(cell('At', k.t, (t) => m.updateMarker(id, k.id, { t: Math.max(0, Math.round(t * 4) / 4) }), { unit: 's', step: 0.25, title: 'Starts at (seconds)' })),
      el('p', { class: 'pn-note' }, `Starts at ${mmss(k.t)}. Drag its flag along the time scale too.`))];
  }

  if (sel?.type === 'comment') {
    const c = m.comment(sel.id);
    const p = R.cur.notes?.get(sel.id)?.at || { x: c?.x || 0, y: c?.y || 0 };
    if (!c) return null;
    return [section('Position', grid(cell('X', p.x, (x) => m.updateComment(c.id, { x, y: p.y })), cell('Y', p.y, (y) => m.updateComment(c.id, { x: p.x, y }))))];
  }

  if (room.kind === 'unsorted') return [el('p', { class: 'pn-note pn-pad' }, 'Select something to place it exactly.')];
  // The song: its time scale.
  const r = room.ruler;
  const setR = (ch) => m.updateRoom(id, { ruler: ch });
  return [
    section('Time scale',
      grid(cell('X', r.x, (x) => setR({ x: Math.round(x) })), cell('Y', r.y, (y) => setR({ y: Math.round(y) })),
        cell('Len', r.seconds, (v) => setR({ seconds: Math.round(v) }), { unit: 's', step: 5, title: 'Length (seconds)' }),
        cell('°', r.angle, (a) => setR({ angle: a }), { unit: '°', title: 'Angle' })),
      el('label', { class: 'tf-slider' }, el('span', {}, 'Zoom of time'),
        el('input', { type: 'range', min: '6', max: '80', step: '1', value: String(r.pps), class: 'pn-range',
          oninput: (e) => { R.cur.draft.set('ruler', { pps: Number(e.target.value) }); R.layout(); },
          onchange: (e) => { R.cur.draft.delete('ruler'); setR({ pps: Number(e.target.value) }); } }),
        el('small', {}, `${r.pps} px/s`))),
    section('Rotate', turn(r.angle, (a) => { R.select({ type: 'ruler' }); setR({ angle: a }); })),
  ];
}
