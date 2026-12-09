// The Comments dock: comments are their own objects on the canvas, each anchored to something (a
// recording or a moment of it, a box or words in it, a picture, a section, a moment of the time
// scale) or floating free, and each in a layer. Two panels: Comment layers (show, hide, rename,
// choose where new comments go, delete) and Comments (every comment, by layer; click one to go to
// it; write a new one on the selection).

import { ui } from 'folio';
import { icon } from './icons.js';
import { mmss } from './objects.js';
import { section, row, btn, iconBtn, ago, clip } from './panel.js';

const { el } = ui;

export function commentLayersPanel(R) {
  const m = R.m;
  const room = R.room;
  const id = room.id;
  const cur = m.currentLayer(id);
  const count = (l) => m.comments(id).filter((c) => c.layer === l.id).length;
  const rows = room.layers.slice().reverse().map((l) => {
    const name = el('span', { class: 'cl-name', title: 'Double-click to rename' }, l.name);
    name.addEventListener('dblclick', () => {
      const input = el('input', { class: 'pn-input cl-rename', value: l.name, maxlength: '40', 'aria-label': 'Layer name' });
      const done = (keep) => { if (keep && input.value.trim()) m.renameLayer(id, l.id, input.value); else R.drawPanels(); };
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
      input.addEventListener('blur', () => done(true));
      name.replaceWith(input); input.focus(); input.select();
    });
    const on = l.id === cur?.id;
    return el('div', { class: `cl-row${l.hidden ? ' off' : ''}${on ? ' cur' : ''}`, style: `--lc:${m.layerColour(id, l.id)}` },
      iconBtn(l.hidden ? 'eyeOff' : 'eye', l.hidden ? 'Show this layer' : 'Hide this layer', () => m.toggleLayer(id, l.id), 'cl-eye'),
      el('button', { type: 'button', class: 'cl-pick', title: on ? 'New comments go in this layer' : 'Put new comments in this layer', 'aria-pressed': String(on), onclick: () => m.setActiveLayer(id, l.id) },
        el('i', { class: 'cl-dot' }), name, el('small', {}, `${count(l)}`)),
      iconBtn('trash', `Delete ${l.name} and its comments`, () => { m.removeLayer(id, l.id); R.toast(`${l.name} deleted. Ctrl+Z brings it back.`); }, 'cl-del'));
  });
  const anyHidden = room.layers.some((l) => l.hidden);
  const look = R.commentLook === 'cards' ? 'cards' : 'pins';
  return [
    el('div', { class: 'cl-look' }, el('span', {}, 'On the canvas'), el('div', { class: 'ap-seg', role: 'radiogroup', 'aria-label': 'Show comments on the canvas as' },
      [['pins', 'Pins'], ['cards', 'Cards']].map(([v, t]) => el('button', { type: 'button', role: 'radio', class: look === v ? 'on' : '', 'aria-checked': String(look === v), onclick: () => R.setCommentLook(v) }, t)))),
    el('div', { class: 'cl-list' }, rows.length ? rows : el('p', { class: 'pn-note pn-pad' }, 'No layers yet. The first comment starts one.')),
    el('div', { class: 'dk-foot' },
      btn('New layer', () => { const l = m.addLayer(id); if (l) { m.setActiveLayer(id, l.id); R.toast(`${l.name}: new comments go in it.`); } }, { ic: 'plus', title: 'A new layer of comments, e.g. for a listening session' }),
      room.layers.length ? btn(anyHidden ? 'Show all' : 'Hide all', () => { for (const l of room.layers) if (!!l.hidden === !anyHidden) m.toggleLayer(id, l.id); }, { ic: anyHidden ? 'eye' : 'eyeOff' }) : null),
  ];
}

// What a comment is anchored to, in words.
export function anchorLabel(R, c) {
  const m = R.m;
  const room = R.room;
  if (c.target === 'room') return 'Floating on the canvas';
  if (c.target === 'ruler') return `The time scale at ${mmss(c.at?.t || 0)}`;
  if (String(c.target).startsWith('marker:')) { const k = room.markers.find((x) => `marker:${x.id}` === c.target); return k ? `The section ${k.name}` : 'A section'; }
  const it = m.item(c.target);
  if (!it) return 'Something deleted';
  const what = `"${m.headline(it, 28)}"`;
  if (c.at?.t != null) return `${what} at ${mmss(c.at.t)}`;
  if (c.at?.version) { const v = it.versions?.find((x) => x.id === c.at.version); if (v) return `The words "${clip(v.text.slice(c.at.start, c.at.end), 30)}" in ${what}`; }
  return what;
}

export function commentsListPanel(R) {
  const m = R.m;
  const room = R.room;
  const id = room.id;
  const sel = R.cur.sel;
  const onSel = R.commentFilter === 'sel';
  const selTarget = sel?.type === 'item' ? sel.id : sel?.type === 'marker' ? `marker:${sel.id}` : sel?.type === 'ruler' ? 'ruler' : null;
  const all = m.comments(id).filter((c) => !onSel || (selTarget && c.target === selTarget) || (sel?.type === 'comment' && c.id === sel.id));
  const order = new Map(room.layers.map((l, i) => [l.id, i]));
  const groups = new Map();
  for (const c of all.slice().sort((a, b) => a.created - b.created)) { if (!groups.has(c.layer)) groups.set(c.layer, []); groups.get(c.layer).push(c); }
  const list = [...groups].sort((a, b) => (order.get(b[0]) ?? 0) - (order.get(a[0]) ?? 0)).map(([lid, cs]) => {
    const l = room.layers.find((x) => x.id === lid);
    return el('div', { class: `cm-group${l?.hidden ? ' off' : ''}`, style: `--lc:${m.layerColour(id, lid)}` },
      el('div', { class: 'cm-glabel' }, el('i'), l?.name || 'Layer', l?.hidden ? el('em', {}, 'hidden') : null),
      cs.map((c) => el('div', { class: `cm-row${sel?.type === 'comment' && sel.id === c.id ? ' on' : ''}`, role: 'button', tabindex: '0',
        onclick: () => { if (l?.hidden) m.toggleLayer(id, lid); R.select({ type: 'comment', id: c.id }); R.revealComment(c.id); },
        onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } },
      el('div', { class: 'cm-meta' }, el('b', {}, c.by || 'You'), el('small', {}, ago(c.created)),
        iconBtn('close', 'Delete this comment', (e) => { e.stopPropagation(); m.removeComment(c.id); if (sel?.id === c.id) R.select(null); }, 'cm-del')),
      el('div', { class: 'cm-on' }, icon(c.target === 'room' ? 'comment' : 'pin'), anchorLabel(R, c)),
      el('p', {}, c.text))));
  });

  // Writing a new one: on the selection (placed beside it on the canvas), or floating.
  const ta = el('textarea', { class: 'pn-input cm-in', rows: '2', placeholder: 'Write a comment…', 'aria-label': 'New comment' });
  ta.value = R.cur.commentDraft || '';
  ta.addEventListener('input', () => { R.cur.commentDraft = ta.value; });
  const where = R.commentHere();
  const add = () => {
    const text = ta.value.trim();
    if (!text) return;
    const c = m.addComment(id, { ...R.commentHere(), text });
    ta.value = ''; R.cur.commentDraft = ''; R.cur.wordSel = null;
    if (c) R.select({ type: 'comment', id: c.id });
  };
  ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } });
  const cur = m.currentLayer(id);
  return [
    el('div', { class: 'cm-filter ap-seg', role: 'radiogroup', 'aria-label': 'Show' },
      [['all', 'All'], ['sel', 'On the selection']].map(([v, t]) => el('button', { type: 'button', role: 'radio', class: (R.commentFilter || 'all') === v ? 'on' : '', 'aria-checked': String((R.commentFilter || 'all') === v), onclick: () => { R.commentFilter = v; R.drawPanels(['comments']); } }, t))),
    el('div', { class: 'cm-list' }, list.length ? list : el('p', { class: 'pn-note pn-pad' }, onSel ? 'No comments on the selection.' : 'No comments yet. Use the Comment tool (C) to place one anywhere, or write one below.')),
    section(null,
      el('div', { class: 'cm-scope' }, icon(where.target === 'room' ? 'comment' : 'pin'), el('span', {}, `On ${where.label}`), cur ? el('em', { style: `--lc:${m.layerColour(id, cur.id)}` }, el('i'), cur.name) : null),
      ta, row(el('small', { class: 'pn-hint' }, 'Ctrl+Enter'), btn('Comment', add, { cls: 'primary' }))),
  ];
}
