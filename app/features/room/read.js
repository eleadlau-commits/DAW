// Read: the song as a finished sheet. Sections in order; lyrics set large, words as notes beside
// them, memos to play, pictures inline. What isn't placed yet waits folded at the end.

import { ui } from 'folio';

const { el } = ui;

export function openRead(room, roomId) {
  const m = room.m;
  const r = m.room(roomId);
  if (!r) return;
  const d = ui.dialog({ title: r.title, className: 'room-read', onClose: () => d.element.remove() });
  const piece = (item) => {
    if (item.kind === 'lyrics') return el('p', { class: 'read-lyrics' }, item.text || '');
    if (item.kind === 'words') return el('p', { class: 'read-words' }, item.text || '');
    if (item.kind === 'memo') {
      const a = el('audio', { controls: true, preload: 'none' });
      m.mediaUrl(item.media).then((u) => { if (u) a.src = u; });
      return el('div', { class: 'read-memo' }, a, item.text ? el('span', {}, item.text) : null);
    }
    if (item.kind === 'picture') {
      const img = el('img', { alt: item.text || 'Picture' });
      m.mediaUrl(item.media).then((u) => { if (u) img.src = u; });
      return el('figure', { class: 'read-pic' }, img, item.text ? el('figcaption', {}, item.text) : null);
    }
    return null;
  };
  const sections = r.sections.map((s) => {
    const items = m.inSection(roomId, s.id);
    return el('section', { class: 'read-section' }, el('h3', {}, s.name), items.length ? items.map(piece) : el('p', { class: 'hint small' }, 'Nothing here yet.'));
  });
  const loose = m.inSection(roomId, null);
  d.setContent(el('div', { class: 'read' },
    sections.length ? sections : ui.hint('This song has no sections yet. Add one in the Song view.'),
    loose.length ? el('details', { class: 'advanced read-loose' }, el('summary', {}, `Not in the song yet (${loose.length})`), loose.map(piece)) : null));
  d.open();
}
