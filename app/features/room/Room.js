// Room: one song's room, opened full screen. The same material is drawn in two shapes, the web
// (the mess, where things were dropped) and the song (sections in order), and every shape in
// between: the Web/Song switch morphs from one to the other, and the slider scrubs the morph.
//
// Offers the `room` service: open(roomId). Defines the slot `room.tools` (buttons on a room's
// top bar). Saved data: 'shape' → { [roomId]: 0..1 } (where each room's slider was left).

import { Feature, ui } from 'folio';
import { webLayout, songLayout, mix, ease, dropTarget } from './layout.js';
import { openEditor, pickSection } from './editor.js';
import { openRead } from './read.js';
import { addPicture, addAudioFile } from './files.js';
import { kindIcon } from './icons.js';

const { el } = ui;

// A bar of what the room's material is to the song: in it, feeding it, undecided, binned.
export function fateBar(p) {
  if (!p.total) return [];
  return ['song', 'feeding', 'loose', 'bin'].map((f) => el('i', { class: `f-${f}`, style: `width:${(p.fates[f] / p.total) * 100}%` }));
}
export function fateWords(p) {
  if (!p.total) return 'Nothing gathered yet';
  const parts = [`${p.fates.song} in the song`];
  if (p.fates.feeding) parts.push(`${p.fates.feeding} feeding it`);
  if (p.fates.loose) parts.push(`${p.fates.loose} undecided`);
  if (p.fates.bin) parts.push(`${p.fates.bin} in the bin`);
  return parts.join(' · ');
}

export default class Room extends Feature {
  start() {
    this.m = this.use('material');
    this.shape = this.storage.get('shape', {});
    this.audio = null;
    this.defineSlot('room.tools', 'A button on an open room\'s top bar: { id, label, icon, order, onClick(roomId) }.');
    this.provide('room', { open: (id) => this.open(id), kindIcon });
    this.on('material:changed', ({ room }) => { if (this.current && (!room || room === this.current.id)) this.redraw(); });
  }

  // ---- Opening ----

  open(roomId) {
    const room = this.m.room(roomId);
    if (!room) return;
    this.close();
    const t = this.shape[roomId] ?? 0;
    this.current = { id: roomId, t, cards: new Map(), anim: null };
    const d = ui.dialog({ title: '', className: 'room-dialog', onClose: () => this.closed() });
    this.dialog = d;

    this.titleBtn = el('button', { type: 'button', class: 'room-title', title: 'Rename', onclick: () => this.rename() });
    this.methodChip = el('span', { class: 'room-method' });
    this.hintLine = el('p', { class: 'room-hint' });
    this.meter = el('div', { class: 'room-meter fate-bar', role: 'img' });

    this.webBtn = el('button', { type: 'button', onclick: () => this.goTo(0) }, 'Web');
    this.songBtn = el('button', { type: 'button', onclick: () => this.goTo(1) }, 'Song');
    this.slider = el('input', { type: 'range', min: '0', max: '1000', value: String(Math.round(t * 1000)), class: 'room-slider', 'aria-label': 'Unfold from web to song',
      oninput: (e) => { this.stopAnim(); this.setT(Number(e.target.value) / 1000); },
      onchange: () => this.keepT() });
    const tools = el('div', { class: 'room-tools' },
      el('div', { class: 'seg room-seg' }, this.webBtn, this.songBtn),
      this.slider,
      el('button', { type: 'button', class: 'btn small', onclick: () => openRead(this, roomId) }, kindIcon('read'), 'Read'),
      ...this.slot('room.tools').map((tool) => el('button', { type: 'button', class: 'icon-btn ghost', title: tool.label, 'aria-label': tool.label, onclick: () => tool.onClick(roomId) }, ui.icon(tool.icon || 'dots'))),
      el('button', { type: 'button', class: 'icon-btn ghost', title: 'Delete this song', 'aria-label': 'Delete this song', onclick: () => this.removeRoom() }, ui.icon('trash')));

    this.links = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.links.classList.add('room-links');
    this.bandLayer = el('div', { class: 'room-bands' });
    this.cardLayer = el('div', { class: 'room-cards' });
    this.canvas = el('div', { class: 'room-canvas' }, this.links, this.bandLayer, this.cardLayer);
    this.stage = el('div', { class: 'room-stage', 'data-own-swipe': '' }, this.canvas);
    // A drag on the stage is the room's own, never a pull that closes the window.
    this.stage.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    const add = (kind, label, fn) => el('button', { type: 'button', class: `room-add k-${kind}`, onclick: fn }, kindIcon(kind), el('span', {}, label));
    const bar = el('div', { class: 'room-addbar' },
      add('memo', 'Record', () => this.record()),
      add('lyrics', 'Lyrics', () => this.addText('lyrics')),
      add('words', 'Words', () => this.addText('words')),
      add('picture', 'Picture', () => addPicture(this, roomId)),
      el('button', { type: 'button', class: 'room-add more', title: 'Add an audio file', onclick: () => addAudioFile(this, roomId) }, ui.icon('plus'), el('span', {}, 'Audio file')));

    d.setContent(el('div', { class: 'room' },
      el('div', { class: 'room-head' }, el('div', { class: 'room-name' }, this.titleBtn, this.methodChip), this.meter,
        el('button', { type: 'button', class: 'icon-btn ghost room-close', 'aria-label': 'Close the room', onclick: () => this.close() }, ui.icon('close'))),
      this.hintLine, tools, this.stage, bar));
    d.open();
    this.resize = new ResizeObserver(() => this.layout());
    this.resize.observe(this.stage);
    this.redraw();
  }

  close() { if (this.dialog) this.dialog.close(); }

  closed() {
    this.stopAnim();
    this.resize?.disconnect();
    this.audio?.pause();
    this.dialog?.element.remove();
    this.dialog = null;
    this.current = null;
    this.refresh();
  }

  // ---- Drawing ----

  redraw() {
    if (!this.current) return;
    const room = this.m.room(this.current.id);
    if (!room) return this.close();
    const method = this.m.method(room.method);
    this.titleBtn.textContent = room.title;
    this.methodChip.textContent = method?.name || 'No method';
    const p = this.m.progress(room.id);
    const grown = this.m.links(room.id).length;
    const stage = method?.stageOf?.({ total: p.total, placed: p.placed, grown, undecided: p.fates.loose });
    const s = method?.stages?.find((x) => x.id === stage);
    this.hintLine.replaceChildren(...(s ? [el('b', {}, `${s.name}. `), s.hint] : []));
    this.meter.replaceChildren(...fateBar(p));
    const words = fateWords(p);
    this.meter.setAttribute('aria-label', words);
    this.meter.title = words;
    this.drawCards(room);
    this.layout();
  }

  drawCards(room) {
    const items = this.m.items(room.id);
    const cards = this.current.cards;
    const keep = new Set(items.map((i) => i.id));
    for (const [id, node] of cards) if (!keep.has(id)) { node.remove(); cards.delete(id); }
    for (const item of items) {
      const node = this.card(item);
      const old = cards.get(item.id);
      if (old) old.replaceWith(node); else this.cardLayer.append(node);
      cards.set(item.id, node);
    }
    this.bandLayer.replaceChildren();
  }

  card(item) {
    const node = el('div', { class: `room-card k-${item.kind}`, tabindex: '0', role: 'button', 'aria-label': `${this.m.KINDS[item.kind]?.label || 'Item'}: ${this.m.headline(item)}`,
      onkeydown: (e) => { if (e.key === 'Enter') openEditor(this, item.id); } });
    const head = el('div', { class: 'card-kind' }, kindIcon(item.kind), el('span', {}, this.m.KINDS[item.kind]?.label || item.kind));
    const grip = el('span', { class: 'card-grip', title: 'Drag to move', 'aria-hidden': 'true' }, kindIcon('grip'));
    head.append(grip);
    node.append(head);
    if (item.kind === 'picture') {
      const img = el('img', { alt: item.text || 'Picture', draggable: 'false' });
      if (item.media) this.m.mediaUrl(item.media).then((u) => { if (u) img.src = u; });
      node.append(el('div', { class: 'card-pic' }, img));
      if (item.text) node.append(el('div', { class: 'card-cap' }, this.m.headline(item, 40)));
    } else if (item.kind === 'memo') {
      const play = el('button', { type: 'button', class: 'card-play', 'aria-label': 'Play', onclick: (e) => { e.stopPropagation(); this.play(item, play); } }, kindIcon('play'));
      play.addEventListener('pointerdown', (e) => e.stopPropagation());
      node.append(el('div', { class: 'card-memo' }, play,
        el('div', { class: 'card-memo-text' }, el('span', {}, item.text ? this.m.headline(item, 40) : 'Voice memo'), el('small', {}, this.m.seconds(item.seconds) || ''))));
    } else {
      node.append(el('div', { class: 'card-text' }, item.text || el('span', { class: 'card-empty' }, 'Empty: tap to write')));
    }
    const kids = this.m.children(item.id).length;
    if (kids) node.append(el('span', { class: 'card-badge', title: `${kids} grew from this` }, `↳ ${kids}`));
    if (item.binned) node.append(el('span', { class: 'card-binned' }, 'In the bin'));
    this.dragging(node, item);
    return node;
  }

  // Positions for the current t; called on every change, resize and animation frame.
  layout() {
    const c = this.current;
    if (!c || !this.stage) return;
    const room = this.m.room(c.id);
    if (!room) return;
    const W = Math.max(280, this.stage.clientWidth);
    const narrow = W < 560;
    const items = this.m.items(room.id);
    const fates = this.m.fates(room.id);
    const fate = (i) => fates.get(i.id)?.fate || 'loose';
    const bySection = new Map(room.sections.map((s) => [s.id, this.m.inSection(room.id, s.id).filter((i) => fate(i) === 'song')]));
    // Undecided material waits in "Not in the song yet" (an item whose section is gone counts too).
    const loose = items.filter((i) => fate(i) === 'loose').sort((a, b) => (a.section == null ? 0 : 1) - (b.section == null ? 0 : 1) || a.order - b.order);
    const binned = items.filter((i) => fate(i) === 'bin');
    const feeding = items.filter((i) => fate(i) === 'feeding').map((i) => [i.id, fates.get(i.id).host]);
    c.fates = fates;
    c.web = webLayout(items, { W, H: this.stage.clientHeight, narrow });
    c.song = songLayout(room.sections, bySection, loose, { W, narrow, feeding, binned });
    c.bySection = bySection;
    c.loose = loose;
    this.paint();
  }

  paint() {
    const c = this.current;
    if (!c?.web) return;
    const k = ease(c.t);
    const now = mix(c.web, c.song, k);
    this.canvas.style.width = `${now.width}px`;
    this.canvas.style.height = `${now.height}px`;
    for (const [id, node] of c.cards) {
      const p = now.pos.get(id);
      if (!p || node.classList.contains('dragging')) continue;
      node.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.tilt}deg)`;
      node.style.width = `${p.w}px`;
      node.style.height = `${p.h}px`;
      const f = c.fates?.get(id)?.fate || 'loose';
      node.dataset.fate = f;
      // Feeding material slides under the card it fed as the song takes shape.
      node.style.zIndex = f === 'feeding' && k > 0.5 ? '0' : '1';
    }
    this.paintLinks(now, 1 - k);
    this.paintBands(k);
    this.canvas.classList.toggle('is-web', c.t === 0);
    this.canvas.classList.toggle('is-song', c.t === 1);
    this.webBtn.classList.toggle('on', c.t < 0.5);
    this.songBtn.classList.toggle('on', c.t >= 0.5);
    this.webBtn.setAttribute('aria-pressed', String(c.t < 0.5));
    this.songBtn.setAttribute('aria-pressed', String(c.t >= 0.5));
  }

  paintLinks(now, alpha) {
    const svg = this.links;
    svg.setAttribute('width', now.width);
    svg.setAttribute('height', now.height);
    svg.style.opacity = String(alpha);
    if (alpha < 0.02) { svg.replaceChildren(); return; }
    const NS = 'http://www.w3.org/2000/svg';
    const paths = this.m.links(this.current.id).map((l) => {
      const a = now.pos.get(l.from);
      const b = now.pos.get(l.to);
      if (!a || !b) return null;
      const x1 = a.x + a.w / 2; const y1 = a.y + a.h;
      const x2 = b.x + b.w / 2; const y2 = b.y;
      const dy = Math.max(40, Math.abs(y2 - y1) / 2);
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`);
      return path;
    }).filter(Boolean);
    svg.replaceChildren(...paths);
  }

  paintBands(k) {
    const c = this.current;
    const room = this.m.room(c.id);
    if (k < 0.02) { this.bandLayer.replaceChildren(); this.bandLayer.style.opacity = '0'; return; }
    this.bandLayer.style.opacity = String(k);
    this.bandLayer.classList.toggle('live', k > 0.5);
    if (this.bandLayer.childElementCount === c.song.bands.length + 1 && this.bandLayer.dataset.key === this.bandKey(c)) return;
    this.bandLayer.dataset.key = this.bandKey(c);
    const nodes = c.song.bands.map((b, i) => {
      const style = `transform:translate(${b.x}px,${b.y}px);width:${b.w}px;height:${b.h}px`;
      if (b.kind === 'loose') return el('div', { class: 'room-band loose', style }, el('div', { class: 'band-head' }, el('span', { class: 'band-name' }, b.name), el('span', { class: 'band-count' }, b.count ? `${b.count} undecided` : 'everything has a fate')));
      if (b.kind === 'bin') return el('div', { class: 'room-band bin', style }, el('div', { class: 'band-head' }, el('span', { class: 'band-name' }, b.name), el('span', { class: 'band-count' }, `${b.count} kept aside, drag one out to bring it back`)));
      const idx = room.sections.findIndex((s) => s.id === b.id);
      return el('div', { class: 'room-band', style },
        el('div', { class: 'band-head' },
          el('span', { class: 'band-num' }, String(i + 1)),
          el('button', { type: 'button', class: 'band-name', title: 'Rename', onclick: () => this.renameSection(b.id) }, b.name),
          el('span', { class: 'band-count' }, b.count ? String(b.count) : 'drag material here'),
          el('span', { class: 'band-tools' },
            el('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'Move up', disabled: idx === 0, onclick: () => this.m.moveSection(c.id, b.id, -1) }, kindIcon('up')),
            el('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'Move down', disabled: idx === room.sections.length - 1, onclick: () => this.m.moveSection(c.id, b.id, 1) }, kindIcon('down')),
            el('button', { type: 'button', class: 'icon-btn ghost', 'aria-label': 'Remove section', onclick: () => this.removeSection(b.id) }, ui.icon('close')))));
    });
    nodes.push(el('button', { type: 'button', class: 'btn small band-add', style: `transform:translate(8px,${c.song.addY}px)`, onclick: () => this.addSection() }, ui.icon('plus'), 'Add a section'));
    this.bandLayer.replaceChildren(...nodes);
  }

  bandKey(c) {
    return `${c.song.addY}|` + c.song.bands.map((b) => `${b.id}:${b.name}:${b.count}:${Math.round(b.y)}:${Math.round(b.h)}:${Math.round(b.w)}`).join('|');
  }

  // ---- The morph ----

  setT(t) {
    if (!this.current) return;
    this.current.t = Math.max(0, Math.min(1, t));
    this.slider.value = String(Math.round(this.current.t * 1000));
    this.paint();
  }

  keepT() {
    if (!this.current) return;
    this.shape[this.current.id] = Math.round(this.current.t * 1000) / 1000;
    this.storage.set('shape', this.shape);
  }

  goTo(target) {
    const c = this.current;
    if (!c) return;
    this.stopAnim();
    if (ui.reduceMotion()) { this.setT(target); this.keepT(); return; }
    const from = c.t;
    const ms = 650 * Math.abs(target - from) + 150;
    const t0 = performance.now();
    const step = (now) => {
      const f = Math.min(1, (now - t0) / ms);
      this.setT(from + (target - from) * f);
      if (f < 1) c.anim = requestAnimationFrame(step);
      else { c.anim = null; this.keepT(); }
    };
    c.anim = requestAnimationFrame(step);
  }

  stopAnim() {
    if (this.current?.anim) cancelAnimationFrame(this.current.anim);
    if (this.current) this.current.anim = null;
  }

  // ---- Dragging: in the web a card moves freely; in the song it lands in a section ----

  dragging(node, item) {
    let start = null;
    const down = (e) => {
      if (e.button !== 0 || !this.current) return;
      const t = this.current.t;
      const onGrip = !!e.target.closest('.card-grip');
      // On a touch screen in the song, only the grip drags, so the page still scrolls.
      if (e.pointerType === 'touch' && t > 0 && !onGrip) { start = { tapOnly: true, x: e.clientX, y: e.clientY }; return; }
      const p = (t === 0 ? this.current.web : t === 1 ? this.current.song : null)?.pos.get(item.id);
      start = { x: e.clientX, y: e.clientY, p, moved: false, tapOnly: !p };
      node.setPointerCapture?.(e.pointerId);
    };
    const move = (e) => {
      if (!start || start.tapOnly) return;
      const dx = e.clientX - start.x; const dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 6) return;
      if (!start.moved) { start.moved = true; node.classList.add('dragging'); }
      node.style.transform = `translate(${start.p.x + dx}px, ${start.p.y + dy}px) rotate(${this.current.t === 0 ? 2 : 0}deg) scale(1.03)`;
      if (this.current.t === 1) this.markDrop(start.p.x + dx + start.p.w / 2, start.p.y + dy + 20);
    };
    const up = (e) => {
      const s = start;
      start = null;
      if (!s) return;
      if (s.tapOnly) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) openEditor(this, item.id);
        return;
      }
      if (!s.moved) { openEditor(this, item.id); return; }
      node.classList.remove('dragging');
      this.markDrop(null);
      const x = s.p.x + (e.clientX - s.x);
      const y = s.p.y + (e.clientY - s.y);
      if (this.current.t === 0) {
        this.m.updateItem(item.id, { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) });
      } else {
        const c = this.current;
        const target = dropTarget(c.song, c.bySection, c.loose, x + s.p.w / 2, y + 20, item.id);
        if (target?.bin) this.m.bin(item.id, true);
        else if (target) {
          if (item.binned && target.section == null) this.m.bin(item.id, false);
          else this.m.place(item.id, target.section, target.index);
        } else this.paint();
      }
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', () => { start = null; node.classList.remove('dragging'); this.markDrop(null); this.paint(); });
  }

  markDrop(x, y) {
    const c = this.current;
    const bands = [...this.bandLayer.querySelectorAll('.room-band')];
    const i = x == null ? -1 : c.song.bands.findIndex((b) => y >= b.y && y <= b.y + b.h);
    bands.forEach((b, j) => b.classList.toggle('drop', j === i));
  }

  // ---- Adding material ----

  // A place in the web near the middle of what's on screen.
  webSpot() {
    const s = this.stage;
    const jitter = () => Math.round((Math.random() - 0.5) * 80);
    return { x: Math.max(8, Math.round(s.scrollLeft + s.clientWidth / 2 - 100 + jitter())), y: Math.max(8, Math.round(s.scrollTop + s.clientHeight / 2 - 60 + jitter())) };
  }

  async addText(kind) {
    const item = await this.m.addItem(this.current.id, { kind, text: '', ...(this.current.t === 0 ? this.webSpot() : {}) });
    openEditor(this, item.id, { fresh: true });
  }

  async record() {
    const rec = this.use('recorder');
    if (!rec) return addAudioFile(this, this.current.id);
    const roomId = this.current.id;
    const take = await rec.record();
    if (!take) return;
    await this.m.addItem(roomId, { kind: 'memo', text: '', seconds: take.seconds, ...(this.current?.t === 0 ? this.webSpot() : {}) }, take.blob);
    this.toast('Memo kept.');
  }

  play(item, button) {
    const swap = (playing) => button.replaceChildren(kindIcon(playing ? 'pause' : 'play'));
    if (this.audio && this.playing === item.id && !this.audio.paused) { this.audio.pause(); return; }
    this.audio?.pause();
    this.m.mediaUrl(item.media).then((url) => {
      if (!url) return this.toast('This memo\'s recording is not on this device.');
      this.audio = new Audio(url);
      this.playing = item.id;
      this.audio.onplay = () => swap(true);
      this.audio.onpause = this.audio.onended = () => swap(false);
      this.audio.play().catch(() => this.toast('Could not play this memo.'));
    });
  }

  // ---- Small windows ----

  ask({ title, value = '', placeholder = '', ok = 'Save', chips = [] }) {
    return new Promise((resolve) => {
      let answer = null;
      const d = ui.dialog({ title, size: 'box', onClose: () => { d.element.remove(); resolve(answer); } });
      const input = el('input', { type: 'text', class: 'field', value, placeholder, maxlength: '120', id: 'room-ask-input' });
      const done = (v) => { answer = v; d.close(); };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(input.value); });
      d.setContent(
        chips.length ? el('div', { class: 'room-chips' }, chips.map((c) => el('button', { type: 'button', class: 'btn small', onclick: () => done(c) }, c))) : null,
        input,
        el('div', { class: 'row room-ask-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: () => done(input.value) }, ok)));
      d.open();
      setTimeout(() => input.focus(), 30);
    });
  }

  async rename() {
    const room = this.m.room(this.current.id);
    const name = await this.ask({ title: 'Name this song', value: room.title });
    if (name && name.trim()) this.m.renameRoom(room.id, name);
  }

  async renameSection(id) {
    const room = this.m.room(this.current.id);
    const s = room.sections.find((x) => x.id === id);
    const name = await this.ask({ title: 'Name this section', value: s?.name || '' });
    if (name && name.trim()) this.m.renameSection(room.id, id, name);
  }

  async addSection() {
    const room = this.m.room(this.current.id);
    const method = this.m.method(room.method);
    const name = await this.ask({ title: 'Add a section', placeholder: 'Or type a name', ok: 'Add', chips: method?.suggest || ['Verse', 'Chorus', 'Bridge'] });
    if (name && name.trim()) this.m.addSection(room.id, name);
  }

  removeSection(id) {
    const room = this.m.room(this.current.id);
    const s = room.sections.find((x) => x.id === id);
    this.m.removeSection(room.id, id);
    this.toast(`Removed ${s?.name || 'the section'}. Its material is back in the web.`);
  }

  removeRoom() {
    const room = this.m.room(this.current.id);
    const d = ui.dialog({ title: 'Delete this song?', size: 'box', onClose: () => d.element.remove() });
    d.setContent(ui.hint(`"${room.title}" and everything in it (${this.m.items(room.id).length} items) will be deleted from this device. If it's shared and you own it, it's deleted for everyone; otherwise you leave it.`),
      el('div', { class: 'row room-ask-buttons' },
        el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Keep it'),
        el('button', { type: 'button', class: 'btn danger', onclick: () => { d.close(); this.close(); this.m.removeRoom(room.id); this.toast(`Deleted "${room.title}".`); } }, 'Delete')));
    d.open();
  }

  pickSection(itemId) { return pickSection(this, itemId); }
}
