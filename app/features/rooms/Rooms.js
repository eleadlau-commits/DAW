// Songs: the tab the app opens on. Every room as a card: its title, method, a little map of its
// material (each dot a memo, lyric, note or picture, where it sits in the web), and a bar for how
// much of it has found a place in the song. + starts a new song.
//
// Saved data: none (rooms live in Material).

import { Feature, ui, time } from 'folio';

const { el } = ui;
const NS = 'http://www.w3.org/2000/svg';

const fateBar = (p) => (p.total ? ['song', 'feeding', 'loose', 'bin'].map((f) => el('i', { class: `f-${f}`, style: `width:${(p.fates[f] / p.total) * 100}%` })) : []);
function fateWords(p) {
  if (!p.total) return 'Nothing gathered yet';
  const parts = [`${p.fates.song} in the song`];
  if (p.fates.feeding) parts.push(`${p.fates.feeding} feeding it`);
  if (p.fates.loose) parts.push(`${p.fates.loose} undecided`);
  if (p.fates.bin) parts.push(`${p.fates.bin} in the bin`);
  return parts.join(' · ');
}

export default class Rooms extends Feature {
  start() {
    this.m = this.use('material');
    this.query = '';
    this.add('views', {
      id: 'songs', label: 'Songs', icon: 'home', order: 10, start: true,
      subtitle: () => { const n = this.m.rooms().length; return `${n} song${n === 1 ? '' : 's'}`; },
      mount: (container, { head, actions }) => {
        head.append(el('input', { type: 'search', id: 'songs-search', class: 'field songs-search', placeholder: 'Search songs and lyrics', 'aria-label': 'Search songs',
          oninput: (e) => { this.query = e.target.value.trim().toLowerCase(); this.draw(); } }));
        actions.append(el('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'New song', title: 'New song', onclick: () => this.create() }, ui.icon('plus')));
        this.list = el('div', { class: 'songs-grid' });
        container.append(this.list);
      },
      render: () => this.draw(),
    });
  }

  matches(room) {
    if (!this.query) return true;
    if (room.title.toLowerCase().includes(this.query)) return true;
    return this.m.items(room.id).some((i) => (i.text || '').toLowerCase().includes(this.query));
  }

  draw() {
    if (!this.list) return;
    const rooms = this.m.rooms();
    const shown = rooms.filter((r) => this.matches(r));
    const newCard = el('button', { type: 'button', class: 'song-new', onclick: () => this.create() }, el('span', { class: 'song-new-plus' }, ui.icon('plus')), el('b', {}, 'New song'), el('span', {}, 'A room for one song'));
    if (!rooms.length) {
      this.list.replaceChildren(newCard, el('p', { class: 'hint songs-empty' }, 'Each song gets a room. Throw in memos, lyrics, words and pictures, then watch them unfold into the song.'));
      return;
    }
    if (!shown.length) { this.list.replaceChildren(el('p', { class: 'empty' }, `No songs match "${this.query}".`)); return; }
    this.list.replaceChildren(...shown.map((r) => this.card(r)), this.query ? null : newCard);
  }

  card(room) {
    const p = this.m.progress(room.id);
    const method = this.m.method(room.method);
    const open = () => this.open(room.id);
    const counts = Object.entries(p.counts).filter(([, n]) => n).map(([k, n]) => el('span', { class: `song-count k-${k}` }, el('i'), `${n} ${this.m.KINDS[k]?.label.toLowerCase() || k}`));
    return el('div', { class: 'song-card', role: 'button', tabindex: '0', onclick: open, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } },
      this.map(room),
      el('div', { class: 'song-body' },
        el('h3', {}, room.title),
        el('div', { class: 'song-meta' }, el('span', {}, method?.name || 'No method'), el('span', {}, time.ago ? time.ago(room.updated) : new Date(room.updated).toLocaleDateString())),
        el('div', { class: 'song-counts' }, counts.length ? counts : el('span', { class: 'hint small' }, 'Empty room')),
        el('div', { class: 'song-bar fate-bar', title: fateWords(p) }, ...fateBar(p)),
        el('div', { class: 'song-bar-label' }, fateWords(p))));
  }

  // A tiny map of the room's web: a dot per item in its kind's colour, lineage as thin lines.
  map(room) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 240 120');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('class', 'song-map');
    svg.setAttribute('aria-hidden', 'true');
    const items = this.m.items(room.id);
    if (!items.length) return svg;
    const pts = new Map();
    let maxX = 1; let maxY = 1;
    items.forEach((it, i) => {
      const a = i * 2.4; const r = 14 + 9 * Math.sqrt(i);
      const x = it.x ?? 300 + Math.cos(a) * r * 4; const y = it.y ?? 200 + Math.sin(a) * r * 3;
      pts.set(it.id, { x, y, kind: it.kind, placed: it.section != null && !it.binned, binned: !!it.binned });
      maxX = Math.max(maxX, x + 200); maxY = Math.max(maxY, y + 120);
    });
    const sx = (x) => 14 + (x / maxX) * 212; const sy = (y) => 12 + (y / maxY) * 96;
    for (const l of this.m.links(room.id)) {
      const a = pts.get(l.from); const b = pts.get(l.to);
      if (!a || !b) continue;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', sx(a.x)); line.setAttribute('y1', sy(a.y)); line.setAttribute('x2', sx(b.x)); line.setAttribute('y2', sy(b.y));
      line.setAttribute('class', 'map-link');
      svg.append(line);
    }
    for (const p of pts.values()) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', sx(p.x)); c.setAttribute('cy', sy(p.y)); c.setAttribute('r', p.placed ? 7 : 5);
      c.setAttribute('class', `map-dot k-${p.kind}${p.placed ? ' placed' : ''}${p.binned ? ' binned' : ''}`);
      svg.append(c);
    }
    return svg;
  }

  open(id) {
    const room = this.use('room');
    if (room) room.open(id);
    else this.toast('The room view is switched off.');
  }

  create() {
    const methods = this.m.methods();
    let chosen = methods[0]?.id || 'seed-to-song';
    const d = ui.dialog({ title: 'New song', size: 'box', className: 'songs-new', onClose: () => d.element.remove() });
    const name = el('input', { type: 'text', class: 'field', id: 'new-song-title', placeholder: 'Working title', maxlength: '120' });
    const cards = methods.map((m) => el('button', { type: 'button', class: `method-card${m.id === chosen ? ' on' : ''}`, 'aria-pressed': String(m.id === chosen),
      onclick: (e) => { chosen = m.id; cards.forEach((c) => { c.classList.toggle('on', c === e.currentTarget); c.setAttribute('aria-pressed', String(c === e.currentTarget)); }); } },
      el('b', {}, m.name), el('span', {}, m.about)));
    const go = () => {
      const room = this.m.createRoom({ title: name.value, method: chosen });
      d.close();
      this.open(room.id);
    };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    d.setContent(
      el('label', { class: 'label', for: 'new-song-title' }, 'Title'), name,
      el('p', { class: 'label' }, 'Method'), el('div', { class: 'method-list' }, cards),
      el('p', { class: 'hint small' }, 'More methods (motif first, theme first, chords first) will come. You can change a room\'s method later without losing anything.'),
      el('div', { class: 'row songs-new-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: go }, 'Open the room')));
    d.open();
    setTimeout(() => name.focus(), 30);
  }
}
