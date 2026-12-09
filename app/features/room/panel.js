// The Properties panel: what the selection IS (a recording and its takes, a box and its versions and
// anchor, a picture, a section, a comment, or the song itself). Where it sits and how it is turned
// is the Transform panel (transform.js), how it looks is Appearance (appearance.js), and comments
// have their own dock (comments.js). The small builders here (section, field, buttons) are shared.

import { ui } from 'folio';
import { icon } from './icons.js';
import { mmss } from './objects.js';
import { audioDuration } from './files.js';

const { el } = ui;

export const ago = (t) => {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

export const btn = (label, onclick, { ic, cls = '', title } = {}) => el('button', { type: 'button', class: `pn-btn ${cls}`, title: title || null, onclick }, ic ? icon(ic) : null, label ? el('span', {}, label) : null);
export const iconBtn = (ic, title, onclick, cls = '') => el('button', { type: 'button', class: `pn-ib ${cls}`, title, 'aria-label': title, onclick }, icon(ic));
// Sections fold like an editor's property groups; which ones are folded is remembered per title.
let FOLDED = new Set(); let REFOLD = () => {};
export const section = (title, ...kids) => {
  const folded = title && FOLDED.has(title);
  return el('section', { class: `pn-sec${folded ? ' folded' : ''}` },
    title ? el('h3', {}, el('button', { type: 'button', class: 'pn-fold', 'aria-expanded': String(!folded), onclick: () => { if (FOLDED.has(title)) FOLDED.delete(title); else FOLDED.add(title); REFOLD(); } }, el('i', { class: 'pn-chev' }), title)) : null,
    folded ? null : kids);
};
export const row = (...kids) => el('div', { class: 'pn-row' }, ...kids);
export const field = (label, input) => el('label', { class: 'pn-field' }, el('span', {}, label), input);

// Sections remember being folded (per title); the room calls this before drawing its panels.
export function setFolds(R, redraw) { FOLDED = R.folded; REFOLD = () => { R.saveFolded(); redraw(); }; }

// The selection's head line (kind, name, fate), at the top of the Properties panel.
export function propertiesPanel(R) {
  const m = R.m;
  const room = R.room;
  const sel = R.cur.sel;
  const item = sel?.type === 'item' ? m.item(sel.id) : null;
  const marker = sel?.type === 'marker' ? room.markers.find((x) => x.id === sel.id) : null;
  const comment = sel?.type === 'comment' ? m.comment(sel.id) : null;
  let head; let body;
  if (item) ({ head, body } = itemPanel(R, item));
  else if (marker) ({ head, body } = markerPanel(R, marker));
  else if (comment) ({ head, body } = commentPanel(R, comment));
  else ({ head, body } = songPanel(R, room));
  return [el('div', { class: 'pn-headline' }, head), ...body];
}

// ---- The song ----

function songPanel(R, room) {
  const m = R.m;
  const id = room.id;
  const head = el('div', { class: 'pn-title' }, icon(room.kind === 'unsorted' ? 'inbox' : 'disc'), el('b', {}, room.kind === 'unsorted' ? 'Unsorted' : 'Song'));
  if (room.kind === 'unsorted') {
    return { head, body: [section(null, el('p', { class: 'pn-note' }, 'Ideas that don\'t belong to a song yet. Select one and send it to a song when it finds its home.'))] };
  }
  const body = [];
  body.push(section('Title', el('input', { class: 'pn-input pn-big', value: room.title, maxlength: '120', onchange: (e) => m.renameRoom(id, e.target.value) })));
  body.push(section('Tags', tagEditor(R, room)));

  const marks = room.markers.map((k) => el('div', { class: 'pn-mk' },
    el('i', { class: 'pn-mkdot' }),
    el('input', { class: 'pn-input', value: k.name, 'aria-label': 'Section name', onchange: (e) => m.updateMarker(id, k.id, { name: e.target.value }) }),
    el('input', { class: 'pn-input pn-time', value: mmss(k.t), 'aria-label': 'Starts at', onchange: (e) => { const t = parseTime(e.target.value, true); if (t != null) m.updateMarker(id, k.id, { t }); } }),
    iconBtn('trash', 'Remove this section', () => m.removeMarker(id, k.id))));
  body.push(section('Sections', el('div', { class: 'pn-list' }, marks.length ? marks : el('p', { class: 'pn-note' }, 'No sections yet. Double-click the time scale to add one.')),
    btn('Add a section at the playhead', () => { const s = R.player?.state; const t = s?.mode === 'song' && s.roomId === id ? s.t : 0; const k = m.addMarker(id, Math.round(t), R.nextSectionName(t)); if (k) R.select({ type: 'marker', id: k.id }); }, { ic: 'marker' })));

  const f = room.finished;
  const s = R.player?.state;
  const playingF = s?.mode === 'media' && s.key === `finished:${id}` && s.playing;
  body.push(section('Finished track',
    f ? el('div', { class: 'pn-final' },
      el('button', { type: 'button', class: `pn-play${playingF ? ' on' : ''}`, 'aria-label': 'Play the finished track', onclick: () => (playingF ? R.player.pause() : R.player.playMedia(f.media, 0, `finished:${id}`)) }, icon(playingF ? 'pause' : 'play')),
      el('div', {}, el('b', {}, f.name), el('small', {}, f.seconds ? mmss(f.seconds) : '')),
      iconBtn('trash', 'Remove the finished track (the recording it came from stays)', () => m.setFinished(id, null)))
      : el('p', { class: 'pn-note' }, 'The draft the song is heading for. The play head on this song\'s pane plays it.'),
    row(btn(f ? 'Replace with a file' : 'Add an audio file', async () => {
      const file = await ui.filePicker('audio/*').pick();
      if (file) await m.setFinished(id, file, { name: file.name.replace(/\.[a-z0-9]+$/i, ''), seconds: await audioDuration(file) });
    }, { ic: 'audio' }))));

  const methods = m.methods();
  if (methods.length > 1) {
    body.push(section('Method', el('select', { class: 'pn-input', onchange: (e) => m.updateRoom(id, { method: e.target.value }) },
      methods.map((x) => el('option', { value: x.id, selected: x.id === room.method }, x.name)))));
  }
  body.push(section(null, row(btn('Delete this song', () => confirmDelete(R, room), { ic: 'trash', cls: 'danger' }))));
  return { head, body };
}

function confirmDelete(R, room) {
  const d = ui.dialog({ title: 'Delete this song?', size: 'box' });
  d.setContent(el('div', { class: 'pn-confirm' },
    el('p', {}, `"${room.title}" and everything in it will be deleted on this device${room.shared ? ' and for everyone it is shared with' : ''}. This can't be undone.`),
    el('div', { class: 'pn-row' },
      btn('Cancel', () => d.close()),
      btn('Delete', () => { d.close(); R.close(); R.m.removeRoom(room.id); }, { cls: 'danger' }))));
  d.open();
}

function tagEditor(R, room, item = null) {
  const m = R.m;
  const chips = room.tags.map((t) => {
    const on = item ? (item.tags || []).includes(t.id) : true;
    return el('span', { class: `pn-tag${on ? ' on' : ''}`, style: `--tc:${t.color}` },
      el('button', { type: 'button', title: item ? (on ? 'Take this tag off' : 'Put this tag on') : t.name,
        onclick: () => { if (item) m.updateItem(item.id, { tags: on ? item.tags.filter((x) => x !== t.id) : [...(item.tags || []), t.id] }); else cycleColor(R, room, t); } }, el('i'), t.name),
      !item ? el('button', { type: 'button', class: 'pn-tagx', title: 'Delete this tag', 'aria-label': `Delete tag ${t.name}`, onclick: () => m.removeTag(room.id, t.id) }, '×') : null);
  });
  const input = el('input', { class: 'pn-input pn-tagin', placeholder: item ? 'New tag' : 'Add a tag', maxlength: '40',
    onkeydown: (e) => {
      if (e.key !== 'Enter' || !e.target.value.trim()) return;
      const tag = m.addTag(room.id, e.target.value);
      if (item && tag) m.updateItem(item.id, { tags: [...new Set([...(item.tags || []), tag.id])] });
      e.target.value = '';
    } });
  return el('div', { class: 'pn-tags' }, chips, input, !item && room.tags.length ? el('small', { class: 'pn-hint' }, 'Click a tag to change its colour.') : null);
}

function cycleColor(R, room, tag) {
  const C = R.m.TAG_COLORS;
  tag.color = C[(C.indexOf(tag.color) + 1) % C.length];
  R.m.updateRoom(room.id, { tags: room.tags });
}

// ---- A section ----

function markerPanel(R, k) {
  const m = R.m;
  const id = R.cur.id;
  const head = el('div', { class: 'pn-title' }, icon('marker'), el('b', {}, 'Section'));
  const body = [section(null,
    field('Name', el('input', { class: 'pn-input pn-big', value: k.name, onchange: (e) => m.updateMarker(id, k.id, { name: e.target.value }) })),
    el('div', { class: 'pn-chips' }, ...(m.method(R.room.method)?.suggest || ['Verse', 'Chorus', 'Bridge']).map((n) => el('button', { type: 'button', class: `pn-chip${n === k.name ? ' on' : ''}`, onclick: () => m.updateMarker(id, k.id, { name: n }) }, n))),
    row(btn('Play from here', () => R.player?.playSong(id, k.t), { ic: 'play' }), btn('Remove', () => { m.removeMarker(id, k.id); R.select(null); }, { ic: 'trash', cls: 'danger' })))];
  return { head, body };
}

// ---- An item ----

function itemPanel(R, item) {
  const m = R.m;
  const room = R.room;
  const label = { memo: 'Recording', lyrics: 'Lyrics', words: 'Note', picture: 'Picture' }[item.kind];
  const fate = m.fates(room.id).get(item.id)?.fate || 'loose';
  const fateName = { song: 'In the song', feeding: 'Feeding the song', loose: 'Undecided', bin: 'In the bin' }[fate];
  const head = el('div', { class: `pn-title k-${item.kind}` }, icon(item.kind), el('b', {}, label), el('span', { class: `pn-fate f-${fate}` }, fateName));
  const body = [];
  if (item.kind === 'memo') body.push(...memoParts(R, item));
  else if (item.kind === 'picture') body.push(...pictureParts(R, item));
  else body.push(...textParts(R, item));
  body.push(section('Tags', tagEditor(R, room, item)));
  body.push(section('Fate', lifeParts(R, item)));
  return { head, body };
}

function lifeParts(R, item) {
  const m = R.m;
  const room = R.room;
  const others = [m.unsorted(), ...m.rooms()].filter((r) => r && r.id !== room.id);
  const grow = (kind, label) => btn(label, async () => {
    const pos = R.cur.parts.get(item.id)?.pos || { x: item.x, y: item.y };
    const child = await m.addItem(room.id, { kind, from: item.id, text: kind === item.kind ? item.text : '', x: Math.round(pos.x + 40), y: Math.round(pos.y + 160) });
    if (child) R.select({ type: 'item', id: child.id });
  }, { ic: kind });
  const parents = m.parents(item.id);
  const kids = m.children(item.id);
  return el('div', { class: 'pn-stack' },
    (parents.length || kids.length) ? el('p', { class: 'pn-note' }, parents.length ? `Grew from ${parents.map((p) => `"${m.headline(p, 24)}"`).join(', ')}. ` : '', kids.length ? `${kids.length} thing${kids.length > 1 ? 's' : ''} grew from it.` : '') : null,
    el('div', { class: 'pn-sub' }, 'Grow from it'),
    row(grow('lyrics', 'Lyrics'), grow('words', 'Note')),
    others.length ? field('Send to', el('select', { class: 'pn-input', onchange: (e) => { if (!e.target.value) return; m.moveToRoom(item.id, e.target.value); R.select(null); R.toast('Sent. Undo is in the other room now.'); } },
      el('option', { value: '' }, 'Another song…'), others.map((r) => el('option', { value: r.id }, r.kind === 'unsorted' ? 'Unsorted' : r.title)))) : null,
    row(btn(item.binned ? 'Take out of the bin' : 'Put in the bin', () => m.bin(item.id, !item.binned), { ic: 'bin' }),
      btn('Delete', () => R.removeSelected(), { ic: 'trash', cls: 'danger' })));
}

// A recording: its name, where it sits, and its stack of takes.
function memoParts(R, item) {
  const m = R.m;
  const room = R.room;
  const s = R.player?.state;
  const out = [];
  out.push(section('Name', el('input', { class: 'pn-input pn-big', value: item.text || '', placeholder: 'Recording', maxlength: '120', onchange: (e) => m.updateItem(item.id, { text: e.target.value }) })));
  const unsorted = room.kind === 'unsorted';
  const playingTake = s?.mode === 'rec' && s.itemId === item.id && s.playing ? s.takeId : null;
  const takes = item.takes.slice().reverse().map((t) => el('div', { class: `pn-take${t.id === item.active ? ' on' : ''}` },
    el('button', { type: 'button', class: 'pn-star', title: t.id === item.active ? 'The take in use' : 'Use this take', 'aria-label': 'Use this take', onclick: () => m.chooseTake(item.id, t.id) }, icon(t.id === item.active ? 'starOn' : 'star')),
    el('button', { type: 'button', class: `pn-play sm${playingTake === t.id ? ' on' : ''}`, 'aria-label': `Play ${t.name}`, onclick: () => (playingTake === t.id ? R.player.pause() : R.player.playRecording(item.id, 0, t.id)) }, icon(playingTake === t.id ? 'pause' : 'play')),
    el('input', { class: 'pn-input pn-tname', value: t.name, 'aria-label': 'Take name', onchange: (e) => m.renameTake(item.id, t.id, e.target.value) }),
    el('small', {}, t.seconds ? mmss(t.seconds) : ''),
    iconBtn('trash', 'Delete this take', () => { m.removeTake(item.id, t.id); R.toast(`${t.name} deleted. Ctrl+Z brings it back.`); })));
  out.push(section(`Takes${item.takes.length ? ` · ${item.takes.length}` : ''}`,
    el('div', { class: 'pn-list' }, takes.length ? takes : el('p', { class: 'pn-note' }, 'No takes yet.')),
    row(btn('Record a take', () => R.record(item.id), { ic: 'rec', cls: 'pn-rec' }), btn('Take from a file', () => R.addAudio(null, item.id), { ic: 'audio' })),
    !unsorted && item.media ? btn('Use the take in use as the finished track', () => { m.useTakeAsFinished(room.id, item); R.toast('Set as the song\'s finished track.'); }, { ic: 'disc' }) : null));
  return out;
}

export function place(R, item) {
  const part = R.cur.parts.get(item.id);
  const r = part?.el.getBoundingClientRect();
  if (!r) return { x: item.x, y: item.y };
  const p = R.canvas.toCanvas(r.left, r.top);
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

// Lyrics and notes: the words (versions side by side, one starred) and where they hang.
function textParts(R, item) {
  const m = R.m;
  const room = R.room;
  const out = [];
  const vs = item.versions;
  const letter = (i) => String.fromCharCode(65 + (i % 26));
  const tabs = vs.map((v, i) => el('button', { type: 'button', class: `pn-vtab${v.id === item.active ? ' on' : ''}`, title: v.id === item.active ? 'In use' : 'Use this version', onclick: () => m.chooseVersion(item.id, v.id) },
    v.id === item.active ? icon('starOn') : null, letter(i)));
  const ta = el('textarea', { class: `pn-text k-${item.kind}`, rows: '7', spellcheck: 'true', placeholder: item.kind === 'lyrics' ? 'Write lyrics…' : 'Write…', 'aria-label': 'Text' });
  ta.value = item.text || '';
  const vid = item.active;
  ta.addEventListener('input', () => m.setVersionText(item.id, vid, ta.value, { quiet: true }));
  ta.addEventListener('change', () => m.setVersionText(item.id, vid, ta.value));
  const remember = () => { R.cur.wordSel = ta.selectionEnd > ta.selectionStart ? { id: item.id, version: vid, start: ta.selectionStart, end: ta.selectionEnd } : null; R.panelHint?.(); };
  for (const ev of ['select', 'keyup', 'mouseup']) ta.addEventListener(ev, remember);
  const activeIdx = vs.findIndex((v) => v.id === item.active);
  out.push(section(item.kind === 'lyrics' ? 'Lyrics' : 'Note',
    el('div', { class: 'pn-vbar' }, el('div', { class: 'pn-vtabs' }, tabs),
      iconBtn('plus', 'New version: a copy of this one to try something else', () => m.addVersion(item.id)),
      vs.length > 1 ? iconBtn('trash', `Delete version ${letter(activeIdx)}`, () => { m.removeVersion(item.id, item.active); R.toast(`Version ${letter(activeIdx)} deleted. Ctrl+Z brings it back.`); }) : null),
    ta,
    vs.length > 1 ? el('small', { class: 'pn-hint' }, 'The starred version is the one the song uses. Flip between them on the canvas too.') : el('small', { class: 'pn-hint' }, 'Try an alternative with +: the original stays as version A.')));

  // Where it hangs
  const a = item.anchor;
  let where;
  if (!a) where = el('p', { class: 'pn-note' }, 'Free on the canvas. Drag its pin onto the time scale or a recording to hang it on that moment.');
  else if (a.to === 'ruler') {
    const sec = m.sectionAt(room, a.t);
    where = el('div', { class: 'pn-stack' }, el('p', { class: 'pn-note' }, `Hung on the song at ${mmss(a.t)}${sec ? `, in ${sec.name}` : ''}.`),
      row(field('At', el('input', { class: 'pn-input pn-time', value: mmss(a.t), onchange: (e) => { const t = parseTime(e.target.value, true); if (t != null) m.setAnchor(item.id, { ...a, t }); } })),
        btn('Play from here', () => R.player?.playSong(room.id, a.t), { ic: 'play' })));
  } else {
    const rec = m.item(a.to);
    where = el('div', { class: 'pn-stack' }, el('p', { class: 'pn-note' }, `Hung on "${m.headline(rec, 30)}" at ${mmss(a.t)}${rec?.at != null ? ` (song ${mmss(rec.at + a.t)})` : ''}. It moves with the recording.`),
      row(field('At', el('input', { class: 'pn-input pn-time', value: mmss(a.t), onchange: (e) => { const t = parseTime(e.target.value, true); if (t != null) m.setAnchor(item.id, { ...a, t }); } })),
        btn('Play from here', () => R.player?.playRecording(a.to, a.t), { ic: 'play' })));
  }
  out.push(section('Anchor', where, a ? row(btn('Let go', () => { const pos = R.cur.parts.get(item.id)?.pos; m.setAnchor(item.id, null); if (pos) m.updateItem(item.id, { x: Math.round(pos.x), y: Math.round(pos.y), angle: Math.round(pos.angle * 10) / 10 }); }, { ic: 'unpin' })) : null));
  return out;
}

function pictureParts(R, item) {
  const m = R.m;
  return [section('Caption', el('input', { class: 'pn-input', value: item.text || '', placeholder: 'What it is', maxlength: '200', onchange: (e) => m.updateItem(item.id, { text: e.target.value }) }))];
}

export const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// "1:23", "83", "1:23.5" → seconds. allowZero lets 0 through.
export function parseTime(text, allowZero = false) {
  const s = String(text || '').trim();
  let v = null;
  const m = s.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
  if (m) v = Number(m[1]) * 60 + Number(m[2]);
  else if (/^\d+(\.\d+)?$/.test(s)) v = Number(s);
  if (v == null || !Number.isFinite(v)) return null;
  if (!allowZero && v <= 0) return null;
  return v;
}

// ---- A comment ----

function commentPanel(R, c) {
  const m = R.m;
  const room = R.room;
  const head = el('div', { class: 'pn-title' }, icon('comment'), el('b', {}, 'Comment'), el('span', { class: 'pn-fate', style: `color:${m.layerColour(room.id, c.layer)}` }, room.layers.find((l) => l.id === c.layer)?.name || ''));
  const ta = el('textarea', { class: 'pn-text', rows: '4', 'aria-label': 'Comment' });
  ta.value = c.text;
  ta.addEventListener('change', () => m.updateComment(c.id, { text: ta.value }));
  ta.addEventListener('keydown', (e) => e.stopPropagation());
  return { head, body: [
    section('Comment', el('div', { class: 'pn-cmeta' }, el('b', {}, c.by || 'You'), el('small', {}, ago(c.created))), ta),
    section('Anchored to', el('p', { class: 'pn-note' }, R.anchorLabel(c)),
      el('small', { class: 'pn-hint' }, 'Drag the dot at the comment\'s corner onto anything on the canvas to anchor it there, or onto empty canvas to let it float.'),
      c.target !== 'room' ? row(btn('Let it float', () => m.updateComment(c.id, { target: 'room', at: null }), { ic: 'unpin' })) : null),
    section('Layer', el('select', { class: 'pn-input', onchange: (e) => m.updateComment(c.id, { layer: e.target.value }) },
      room.layers.map((l) => el('option', { value: l.id, selected: l.id === c.layer }, l.name)))),
    section(null, row(btn('Delete', () => { m.removeComment(c.id); R.select(null); }, { ic: 'trash', cls: 'danger' }))),
  ] };
}

// ---- Objects: every item in the room, newest first, like an editor's layers list ----

export function objectsPanel(R) {
  const m = R.m;
  const room = R.room;
  const fates = m.fates(room.id);
  const names = { memo: 'Recording', lyrics: 'Lyrics', words: 'Note', picture: 'Picture' };
  const items = m.items(room.id).slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  if (!items.length) return el('p', { class: 'pn-note pn-pad' }, 'Nothing here yet. Record, or add lyrics, a note or a picture from the tool rail.');
  const sel = R.cur.sel;
  return el('div', { class: 'pn-items' }, items.map((it) => {
    const fate = fates.get(it.id)?.fate || 'loose';
    const label = (it.text || '').split('\n')[0].trim() || names[it.kind];
    return el('button', { type: 'button', class: `pn-itemrow k-${it.kind}${sel?.type === 'item' && sel.id === it.id ? ' on' : ''}${it.binned ? ' binned' : ''}`,
      title: `${names[it.kind]}: ${label}`, onclick: () => { R.select({ type: 'item', id: it.id }); R.reveal?.(it.id); } },
    icon(it.kind), el('span', {}, label), el('i', { class: `pn-fdot f-${fate}`, title: fate }));
  }));
}
