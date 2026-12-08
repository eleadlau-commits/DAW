// The window for one item: write or listen or look, choose its section, grow something new out
// of it, and see what it grew from and into. Every change saves as you go.

import { ui } from 'folio';
import { kindIcon } from './icons.js';
import { shrink } from './files.js';

const { el } = ui;

export function openEditor(room, itemId, { fresh = false } = {}) {
  const m = room.m;
  const item = m.item(itemId);
  if (!item) return;
  let timer = null;
  let pending = null;
  const flush = () => { clearTimeout(timer); if (pending) { m.updateItem(itemId, pending); pending = null; } };
  const later = (changes) => { pending = { ...(pending || {}), ...changes }; clearTimeout(timer); timer = setTimeout(flush, 500); };

  const kind = m.KINDS[item.kind]?.label || 'Item';
  const d = ui.dialog({ title: kind, className: `room-editor k-${item.kind}`, onClose: () => {
    flush();
    d.element.remove();
    // A new text left empty isn't kept.
    const now = m.item(itemId);
    if (fresh && now && !now.text.trim() && !now.media) m.removeItem(itemId);
  } });

  const method = m.method(m.room(item.room)?.method);
  const body = [];
  if (item.kind === 'memo') {
    const audio = el('audio', { controls: true, preload: 'metadata', class: 'ed-audio' });
    m.mediaUrl(item.media).then((u) => { if (u) audio.src = u; else audio.replaceWith(ui.hint('The recording is not on this device yet.')); });
    body.push(audio);
  }
  if (item.kind === 'picture') {
    const img = el('img', { class: 'ed-pic', alt: item.text || 'Picture' });
    m.mediaUrl(item.media).then((u) => { if (u) img.src = u; });
    body.push(img);
  }
  const big = item.kind === 'lyrics' || item.kind === 'words';
  const text = el('textarea', {
    id: 'ed-text', class: `field ed-text ${item.kind === 'lyrics' ? 'is-lyrics' : ''}`, rows: big ? '10' : '2',
    placeholder: big ? (method?.prompts?.[item.kind] || 'Write here') : (item.kind === 'memo' ? 'What is it? (a hook, a groove, the chorus melody…)' : 'A caption'),
    oninput: (e) => later({ text: e.target.value }),
  });
  text.value = item.text || '';
  body.push(el('label', { class: 'label', for: 'ed-text' }, big ? (item.kind === 'lyrics' ? 'Lyrics' : 'Words') : 'Label'), text);

  // Section
  const sectionPick = el('div', { class: 'ed-row' }, el('span', { class: 'label' }, 'In the song'), sectionSelect(room, item));
  body.push(sectionPick);

  // Grow
  body.push(el('div', { class: 'ed-grow' },
    el('span', { class: 'label' }, 'Grow from this'),
    el('div', { class: 'ed-grow-buttons' }, ['lyrics', 'words', 'memo', 'picture'].map((k) => el('button', { type: 'button', class: `btn small k-${k}`, onclick: () => grow(k) }, kindIcon(k), m.KINDS[k].label)))));

  // Lineage
  const parents = m.parents(itemId);
  const kids = m.children(itemId);
  const chip = (x) => el('button', { type: 'button', class: `ed-chip k-${x.kind}`, onclick: () => { d.close(); openEditor(room, x.id); } }, kindIcon(x.kind), m.headline(x, 40));
  if (parents.length || kids.length) {
    body.push(el('div', { class: 'ed-lineage' },
      parents.length ? el('div', {}, el('span', { class: 'label' }, 'Grew from'), el('div', { class: 'ed-chips' }, parents.map(chip))) : null,
      kids.length ? el('div', {}, el('span', { class: 'label' }, 'Grew into'), el('div', { class: 'ed-chips' }, kids.map(chip))) : null));
  }

  // The bin: decided against, kept aside, never lost.
  const fate = m.fates(item.room).get(itemId);
  const fateLine = { song: 'In the song.', feeding: `Feeding the song through "${m.headline(m.item(fate?.host) || {}, 40)}".`, loose: 'Undecided: not in the song yet.', bin: 'In the bin: kept aside, not deleted.' }[fate?.fate || 'loose'];
  body.push(el('div', { class: 'ed-fate' }, el('span', { class: `ed-fate-dot f-${fate?.fate || 'loose'}` }), el('span', {}, fateLine),
    el('button', { type: 'button', class: 'btn small', onclick: () => { flush(); m.bin(itemId, !item.binned); d.close(); } }, item.binned ? 'Bring it back' : 'Put in the bin')));

  // Delete, asked twice in place
  const del = el('button', { type: 'button', class: 'btn danger small', onclick: () => {
    if (del.dataset.sure) { pending = null; m.removeItem(itemId); d.close(); room.toast(`${kind} deleted.`); return; }
    del.dataset.sure = '1';
    del.textContent = 'Tap again to delete';
    setTimeout(() => { if (del.isConnected) { delete del.dataset.sure; del.textContent = 'Delete'; } }, 3000);
  } }, 'Delete');
  const meta = el('p', { class: 'hint small' }, `Added ${new Date(item.created).toLocaleString()}`);
  body.push(el('div', { class: 'row ed-foot' }, meta, del));

  d.setContent(el('div', { class: 'ed' }, body));
  d.open();
  if (big) setTimeout(() => text.focus(), 60);

  async function grow(kind) {
    flush();
    if (kind === 'memo') {
      const rec = room.use('recorder');
      const take = rec ? await rec.record() : null;
      if (!take) return;
      await m.addItem(item.room, { kind: 'memo', from: itemId, seconds: take.seconds }, take.blob);
      d.close();
      return;
    }
    if (kind === 'picture') {
      const file = await ui.filePicker('image/*').pick();
      if (!file) return;
      await m.addItem(item.room, { kind: 'picture', from: itemId, text: '' }, await shrink(file));
      d.close();
      return;
    }
    const next = await m.addItem(item.room, { kind, from: itemId, text: '' });
    d.close();
    openEditor(room, next.id, { fresh: true });
  }
}

function sectionSelect(room, item) {
  const r = room.m.room(item.room);
  const options = [['', 'Not in the song yet'], ...r.sections.map((s) => [s.id, s.name])];
  return ui.select(options, { value: item.section ?? '', id: 'ed-section', onChange: (v) => room.m.place(item.id, v || null) });
}

export function pickSection(room, itemId) {
  return sectionSelect(room, room.m.item(itemId));
}
