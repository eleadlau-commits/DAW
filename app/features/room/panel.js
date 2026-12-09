// The inspector panel beside the canvas: edits what is selected (a recording and its takes, a box
// and its versions and anchor, a picture, a section, or the song itself) and holds the comments on
// it, in layers ("passes") that can be shown, hidden or deleted at any time.

import { ui } from 'folio';
import { icon } from './icons.js';
import { mmss } from './objects.js';
import { audioDuration } from './files.js';

const { el } = ui;

const ago = (t) => {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const btn = (label, onclick, { ic, cls = '', title } = {}) => el('button', { type: 'button', class: `pn-btn ${cls}`, title: title || null, onclick }, ic ? icon(ic) : null, label ? el('span', {}, label) : null);
const iconBtn = (ic, title, onclick, cls = '') => el('button', { type: 'button', class: `pn-ib ${cls}`, title, 'aria-label': title, onclick }, icon(ic));
// Sections fold like an editor's property groups; which ones are folded is remembered per title.
let FOLDED = new Set(); let REFOLD = () => {};
const section = (title, ...kids) => {
  const folded = title && FOLDED.has(title);
  return el('section', { class: `pn-sec${folded ? ' folded' : ''}` },
    title ? el('h3', {}, el('button', { type: 'button', class: 'pn-fold', 'aria-expanded': String(!folded), onclick: () => { if (FOLDED.has(title)) FOLDED.delete(title); else FOLDED.add(title); REFOLD(); } }, el('i', { class: 'pn-chev' }), title)) : null,
    folded ? null : kids);
};
const row = (...kids) => el('div', { class: 'pn-row' }, ...kids);
const field = (label, input) => el('label', { class: 'pn-field' }, el('span', {}, label), input);

export function renderPanel(R, node) {
  const m = R.m;
  const room = R.room;
  const sel = R.cur.sel;
  const item = sel?.type === 'item' ? m.item(sel.id) : null;
  const marker = sel?.type === 'marker' ? room.markers.find((x) => x.id === sel.id) : null;
  const scroll = node.querySelector('.pn-scroll')?.scrollTop || 0;
  // Keep the focus (and the caret) where it was when the panel is drawn again.
  const fields = () => [...node.querySelectorAll('input, textarea, select')];
  const act = document.activeElement;
  const focusAt = node.contains(act) ? fields().indexOf(act) : -1;
  const focusCls = focusAt >= 0 ? act.className : '';
  const caret = focusAt >= 0 && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null;

  let head; let body; let target;
  if (item) { ({ head, body } = itemPanel(R, item)); target = item.id; }
  else if (marker) { ({ head, body } = markerPanel(R, marker)); target = `marker:${marker.id}`; }
  else { ({ head, body } = songPanel(R, room)); target = 'room'; }

  FOLDED = R.folded; REFOLD = () => { R.saveFolded(); renderPanel(R, node); };
  // Tabs, as in an editor's docked panel: the selection's properties, its comments, and every
  // item in the room as a list (click one to select it).
  const tab = R.panelTab || 'props';
  const nComments = m.commentsOn(room.id, target).length;
  const tabs = el('div', { class: 'pn-tabs', role: 'tablist' }, [['props', 'Properties'], ['comments', nComments ? `Comments ${nComments}` : 'Comments'], ['layers', 'Items']].map(([k, label]) =>
    el('button', { type: 'button', role: 'tab', class: `pn-tab${tab === k ? ' on' : ''}`, 'aria-selected': String(tab === k), onclick: () => { R.panelTab = k; renderPanel(R, node); } }, label)));
  const content = tab === 'comments' ? [commentsPanel(R, target, item)] : tab === 'layers' ? [itemsList(R)] : body;
  const inner = el('div', { class: 'pn-scroll' }, ...content);
  node.replaceChildren(
    el('header', { class: 'pn-head' }, head, iconBtn('close', 'Hide the panel (P)', () => R.togglePanel(), 'pn-hide')),
    tabs, inner);
  inner.scrollTop = scroll;
  if (focusAt >= 0) {
    const f = fields()[focusAt];
    if (f && f.className === focusCls) { f.focus({ preventScroll: true }); if (caret && f.setSelectionRange) try { f.setSelectionRange(...caret); } catch { /* not a text field */ } }
  }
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
  body.push(section('Colour', el('div', { class: 'pn-swatches pn-tints' }, [null, ...m.ROOM_TINTS].map((c) => el('button', {
    type: 'button', class: `pn-sw${(room.color || null) === c ? ' on' : ''}${c ? '' : ' none'}`, style: c ? `--c:${c}` : null,
    title: c ? 'Tint this song\'s pane and room' : 'Clear glass', 'aria-label': c ? `Tint ${c}` : 'No tint', onclick: () => m.updateRoom(id, { color: c }),
  })))));

  const r = room.ruler;
  body.push(section('Time scale',
    row(field('Length', el('input', { class: 'pn-input', value: mmss(r.seconds), onchange: (e) => { const s = parseTime(e.target.value); if (s) m.updateRoom(id, { ruler: { seconds: s } }); else e.target.value = mmss(r.seconds); } })),
      field('Angle', el('div', { class: 'pn-angle' }, el('span', {}, `${Math.round(r.angle * 10) / 10}°`), btn('Rotate', () => { R.select({ type: 'ruler' }); R.setTool('rotate'); }, { ic: 'rotate' })))),
    field('Zoom of time', el('input', { type: 'range', min: '6', max: '80', step: '1', value: String(r.pps), class: 'pn-range',
      oninput: (e) => { R.cur.draft.set('ruler', { pps: Number(e.target.value) }); R.layout(); },
      onchange: (e) => { R.cur.draft.delete('ruler'); m.updateRoom(id, { ruler: { pps: Number(e.target.value) } }); } }))));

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
    field('Starts at', el('input', { class: 'pn-input pn-time', value: mmss(k.t), onchange: (e) => { const t = parseTime(e.target.value, true); if (t != null) m.updateMarker(id, k.id, { t }); } })),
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
  body.push(section('Look', lookParts(R, item)));
  if (room.tags.length || true) body.push(section('Tags', tagEditor(R, room, item)));
  body.push(section('Fate', lifeParts(R, item)));
  return { head, body };
}

function lookParts(R, item) {
  const m = R.m;
  const sw = [null, ...m.TAG_COLORS].map((c) => el('button', {
    type: 'button', class: `pn-sw${(item.color || null) === c ? ' on' : ''}${c ? '' : ' none'}`, style: c ? `--c:${c}` : null,
    title: c ? 'Use this colour' : 'The kind\'s own colour', 'aria-label': c ? `Colour ${c}` : 'Default colour', onclick: () => m.updateItem(item.id, { color: c }),
  }));
  const kids = [field('Colour', el('div', { class: 'pn-swatches' }, sw))];
  if (item.kind === 'lyrics' || item.kind === 'words') {
    const def = item.kind === 'lyrics' ? 17 : 15;
    kids.push(field('Text size', el('div', { class: 'pn-size' },
      el('input', { type: 'range', min: '11', max: '40', step: '1', value: String(item.size || def), class: 'pn-range',
        oninput: (e) => { R.cur.draft.set(item.id, { size: Number(e.target.value) }); R.layout(); e.target.nextSibling.textContent = `${e.target.value}px`; },
        onchange: (e) => { R.cur.draft.delete(item.id); m.updateItem(item.id, { size: Number(e.target.value) }); } }),
      el('small', {}, `${item.size || def}px`))));
  }
  if (item.kind !== 'memo' || item.at == null) {
    kids.push(field('Width', el('input', { type: 'range', min: '120', max: item.kind === 'picture' ? '900' : '640', step: '10', value: String(item.w || (item.kind === 'lyrics' ? 260 : item.kind === 'picture' ? 220 : 220)), class: 'pn-range',
      oninput: (e) => { R.cur.draft.set(item.id, { w: Number(e.target.value) }); R.layout(); },
      onchange: (e) => { R.cur.draft.delete(item.id); m.updateItem(item.id, { w: Number(e.target.value) }); } })));
  }
  const a = R.cur.parts.get(item.id)?.pos?.angle ?? item.angle ?? 0;
  kids.push(field('Angle', el('div', { class: 'pn-angle' }, el('span', {}, `${Math.round(a * 10) / 10}°`), btn('Rotate', () => R.setTool('rotate'), { ic: 'rotate' }),
    a ? btn('Level', () => m.updateItem(item.id, { angle: item.anchor ? 0 : 0 }), {}) : null)));
  return el('div', { class: 'pn-stack' }, kids);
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
  out.push(section('Place', unsorted ? el('p', { class: 'pn-note' }, 'Send it to a song to put it on a time scale.')
    : item.at != null
      ? el('div', { class: 'pn-stack' },
        el('p', { class: 'pn-note' }, `On the time scale at ${mmss(item.at)}, lane ${item.lane + 1}${m.sectionAt(room, item.at) ? `, in ${m.sectionAt(room, item.at).name}` : ''}. It plays when the song plays.`),
        row(field('Starts at', el('input', { class: 'pn-input pn-time', value: mmss(item.at), onchange: (e) => { const t = parseTime(e.target.value, true); if (t != null) m.updateItem(item.id, { at: t }); } })),
          field('Lane', el('input', { class: 'pn-input pn-time', type: 'number', min: '1', max: '7', value: String(item.lane + 1), onchange: (e) => m.updateItem(item.id, { lane: Math.max(0, Math.min(6, Number(e.target.value) - 1)) }) }))),
        row(btn('Take off the time scale', () => { const f = R.cur.parts.get(item.id)?.el; const pos = place(R, item); m.updateItem(item.id, { at: null, x: pos.x, y: pos.y + 140, angle: room.ruler.angle }); f?.blur(); }, { ic: 'unpin' })))
      : el('div', { class: 'pn-stack' }, el('p', { class: 'pn-note' }, 'Free on the canvas: it doesn\'t play with the song. Drag it onto a lane under the time scale, or:'),
        row(btn('Put on the time scale at the playhead', () => { const t = s?.mode === 'song' && s.roomId === room.id ? s.t : 0; const at = Math.round(t * 4) / 4; m.updateItem(item.id, { at, lane: R.freeLane(at, item.seconds || 3) }); }, { ic: 'pin' })))));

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

function place(R, item) {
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

// ---- Comments, in layers ----

function commentsPanel(R, target, item) {
  const m = R.m;
  const room = R.room;
  const id = room.id;
  const all = m.commentsOn(id, target);
  const layers = room.layers;
  const count = (l) => m.comments(id).filter((c) => c.layer === l.id).length;

  const layerRows = layers.map((l, i) => el('div', { class: `pn-layer${l.hidden ? ' off' : ''}${i === layers.length - 1 ? ' cur' : ''}` },
    iconBtn(l.hidden ? 'eyeOff' : 'eye', l.hidden ? 'Show this pass' : 'Hide this pass', () => m.toggleLayer(id, l.id)),
    el('span', { class: 'pn-lname' }, l.name, i === layers.length - 1 ? el('em', {}, 'new comments go here') : null),
    el('small', {}, `${count(l)} · ${ago(l.created)}`),
    iconBtn('trash', `Delete ${l.name} and its comments`, () => { m.removeLayer(id, l.id); R.toast(`${l.name} deleted. Ctrl+Z brings it back.`); })));

  const order = new Map(layers.map((l, i) => [l.id, i]));
  const groups = new Map();
  for (const c of all) { if (!groups.has(c.layer)) groups.set(c.layer, []); groups.get(c.layer).push(c); }
  const list = [...groups].sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0)).map(([lid, cs]) => {
    const l = layers.find((x) => x.id === lid);
    return el('div', { class: `pn-cgroup${l?.hidden ? ' off' : ''}` }, el('div', { class: 'pn-cglabel' }, l?.name || 'Pass'),
      cs.map((c) => commentRow(R, c, item)));
  });

  // Adding
  const ta = el('textarea', { class: 'pn-input pn-cin', rows: '2', placeholder: 'Add a comment…', 'aria-label': 'Comment' });
  ta.value = R.cur.commentDraft || '';
  ta.addEventListener('input', () => { R.cur.commentDraft = ta.value; });
  const scope = el('div', { class: 'pn-cscope' });
  const update = () => {
    const at = where();
    scope.replaceChildren(at.label ? el('span', {}, icon(at.icon || 'comment'), at.label) : el('span', {}, 'On the whole thing'));
  };
  const where = () => {
    if (item?.kind === 'memo') {
      const s = R.player?.state;
      const t = s?.mode === 'rec' && s.itemId === item.id ? s.t : R.cur.recT?.id === item.id ? R.cur.recT.t : null;
      if (t != null && item.media) { const take = item.takes.find((x) => x.id === item.active); return { at: { t: Math.round(t * 100) / 100, take: item.active }, label: `At ${mmss(t)} of ${take?.name || 'the take'}`, icon: 'pin' }; }
      return { at: null, label: 'On the recording (click the strip or play it to comment on a moment)' };
    }
    const w = R.cur.wordSel;
    if (item && w?.id === item.id && w.version === item.active) return { at: { version: w.version, start: w.start, end: w.end }, label: `On "${clip((item.text || '').slice(w.start, w.end), 32)}"`, icon: 'lyrics' };
    if (item?.versions) return { at: null, label: 'On the whole box (select words above to comment on them)' };
    if (target === 'room') return { at: null, label: 'On the song' };
    return { at: null, label: null };
  };
  R.panelHint = update;
  update();
  const add = () => {
    const text = ta.value.trim();
    if (!text) return;
    const { at } = where();
    m.addComment(id, { target, at, text });
    ta.value = '';
    R.cur.commentDraft = '';
    R.cur.wordSel = null;
  };
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } e.stopPropagation(); });
  ta.addEventListener('focus', update);

  return section(null,
    el('div', { class: 'pn-chead' }, el('h3', {}, 'Comments'), btn('New pass', () => { const l = m.addLayer(id); if (l) R.toast(`${l.name} started: new comments go in it.`); }, { ic: 'layers', cls: 'ghost', title: 'Start a new layer of comments, e.g. for a new listening session' })),
    layers.length ? el('div', { class: 'pn-layers' }, layerRows) : null,
    el('div', { class: 'pn-comments' }, list.length ? list : el('p', { class: 'pn-note' }, 'No comments here yet.')),
    el('div', { class: 'pn-cadd' }, scope, ta, row(el('small', { class: 'pn-hint' }, 'Ctrl+Enter'), btn('Comment', add, { cls: 'primary' }))));
}

function commentRow(R, c, item) {
  const m = R.m;
  let quote = null;
  if (c.at?.t != null && item?.kind === 'memo') {
    const take = item.takes.find((t) => t.id === c.at.take);
    quote = el('button', { type: 'button', class: 'pn-cq', title: 'Play from this moment', onclick: () => R.player?.playRecording(item.id, c.at.t, c.at.take || null) }, icon('play'), `${mmss(c.at.t)}${take && item.takes.length > 1 ? ` · ${take.name}` : ''}`);
  } else if (c.at?.version && item?.versions) {
    const v = item.versions.find((x) => x.id === c.at.version);
    const i = item.versions.indexOf(v);
    if (v) quote = el('span', { class: 'pn-cq words' }, `"${clip(v.text.slice(c.at.start, c.at.end), 40)}"${item.versions.length > 1 ? ` · ${String.fromCharCode(65 + i)}` : ''}`);
  }
  return el('div', { class: 'pn-c' },
    el('div', { class: 'pn-cmeta' }, el('b', {}, c.by || 'You'), el('small', {}, ago(c.created)), iconBtn('close', 'Delete this comment', () => m.removeComment(c.id), 'pn-cdel')),
    quote, el('p', {}, c.text));
}

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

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

// ---- Items: every item in the room, newest first, as an editor's layers list ----

function itemsList(R) {
  const m = R.m;
  const room = R.room;
  const fates = m.fates(room.id);
  const names = { memo: 'Recording', lyrics: 'Lyrics', words: 'Note', picture: 'Picture' };
  const items = m.items(room.id).slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  if (!items.length) return section(null, el('p', { class: 'pn-note' }, 'Nothing here yet. Record, or add lyrics, a note or a picture from the tool rail.'));
  const sel = R.cur.sel;
  return el('div', { class: 'pn-items' }, items.map((it) => {
    const fate = fates.get(it.id)?.fate || 'loose';
    const label = (it.text || '').split('\n')[0].trim() || names[it.kind];
    return el('button', { type: 'button', class: `pn-itemrow k-${it.kind}${sel?.type === 'item' && sel.id === it.id ? ' on' : ''}${it.binned ? ' binned' : ''}`,
      title: `${names[it.kind]}: ${label}`, onclick: () => { R.select({ type: 'item', id: it.id }); R.reveal?.(it.id); } },
    icon(it.kind), el('span', {}, label), el('i', { class: `pn-fdot f-${fate}`, title: fate }));
  }));
}
