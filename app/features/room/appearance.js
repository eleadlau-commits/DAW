// The Appearance panel: how the selection looks (colour, text size, how a recording is drawn),
// or for the song, its colour and how its recordings are drawn by default. Nothing here changes
// what a thing is or where it sits.

import { ui } from 'folio';
import { section, field } from './panel.js';

const { el } = ui;

const swatches = (colours, current, set, { none = 'Default colour', title = 'Use this colour' } = {}) =>
  el('div', { class: 'pn-swatches' }, [null, ...colours].map((c) => el('button', {
    type: 'button', class: `pn-sw${(current || null) === c ? ' on' : ''}${c ? '' : ' none'}`, style: c ? `--c:${c}` : null,
    title: c ? title : none, 'aria-label': c ? `Colour ${c}` : none, onclick: () => set(c),
  })));

// A segmented choice, as in an editor's options: [[value, label], ...].
const seg = (choices, current, set, label) => el('div', { class: 'ap-seg', role: 'radiogroup', 'aria-label': label },
  choices.map(([v, text]) => el('button', { type: 'button', role: 'radio', class: current === v ? 'on' : '', 'aria-checked': String(current === v), onclick: () => set(v) }, text)));

// How a recording is drawn: as its waveform, or simply as a line with a triangle to play it (the
// way a song's length shows on its pane on Home).
export const LOOKS = [['wave', 'Waveform'], ['line', 'Line']];
export const stripLook = (room, item) => item?.look || room?.stripLook || 'wave';

export function appearancePanel(R) {
  const m = R.m;
  const room = R.room;
  const sel = R.cur.sel;

  if (sel?.type === 'item') {
    const item = m.item(sel.id);
    if (!item) return null;
    const out = [section('Colour', swatches(m.TAG_COLORS, item.color, (c) => m.updateItem(item.id, { color: c }), { none: 'The kind\'s own colour' }))];
    if (item.kind === 'memo') {
      out.push(section('Draw as', seg([['', `Song default (${LOOKS.find(([v]) => v === (room.stripLook || 'wave'))[1]})`], ...LOOKS], item.look || '', (v) => m.updateItem(item.id, { look: v || undefined }), 'Draw this recording as')));
    }
    if (item.kind === 'lyrics' || item.kind === 'words') {
      const def = item.kind === 'lyrics' ? 16 : 14;
      const size = el('small', {}, `${item.size || def}px`);
      out.push(section('Text', field('Size', el('div', { class: 'pn-size' },
        el('input', { type: 'range', min: '11', max: '40', step: '1', value: String(item.size || def), class: 'pn-range', 'aria-label': 'Text size',
          oninput: (e) => { R.cur.draft.set(item.id, { size: Number(e.target.value) }); R.layout(); size.textContent = `${e.target.value}px`; },
          onchange: (e) => { R.cur.draft.delete(item.id); m.updateItem(item.id, { size: Number(e.target.value) }); } }),
        size))));
    }
    return out;
  }
  if (sel?.type === 'comment') {
    const c = m.comment(sel.id);
    return c ? [el('p', { class: 'pn-note pn-pad' }, 'A comment takes its layer\'s colour. Change its layer in Properties, or the layer in the Comments dock.')] : null;
  }
  if (sel?.type === 'marker') return [el('p', { class: 'pn-note pn-pad' }, 'Sections take the song\'s colour.')];
  if (room.kind === 'unsorted') return [section('Recordings', seg(LOOKS, room.stripLook || 'wave', (v) => m.updateRoom(room.id, { stripLook: v }), 'Draw recordings as'))];
  return [
    section('Song colour', swatches(m.ROOM_TINTS, room.color, (c) => m.updateRoom(room.id, { color: c }), { none: 'Clear glass', title: 'Tint this song\'s pane and room' })),
    section('Recordings', seg(LOOKS, room.stripLook || 'wave', (v) => m.updateRoom(room.id, { stripLook: v }), 'Draw recordings as'),
      el('small', { class: 'pn-hint' }, 'Line draws each recording as its length with a triangle to play it, as on the song\'s pane. Any one recording can differ (select it).')),
  ];
}

