// Home: the first screen. Every song is a pane of glass, and the panes stand in a row like the
// slats of a vertical blind, all turned the same way. Drag, scroll or use the arrow keys to move
// along the row, or use the scroll bar underneath; the row glides on a spring (blinds.js has the
// motion). The slats keep their angle while the row moves: turning them cost smoothness and added
// nothing. Hovering slides a pane part way out along its own face, like a CD from a rack; clicking
// pulls it all the way out and shows what is on it clearly (it shows faintly on every pane); clicking it again opens its room, the pane growing into it. The row starts with
// Unsorted and ends with a pane for adding a song: nothing stands past either end.
//
// A pane shows its title down its left edge and, on its right edge, a line for the song's length
// (log scale) topped with a triangle that plays the latest draft. Pulled out, it shows its tags, a
// few lyric lines, its room's canvas in miniature, and the song's colours.
//
// Saved data: 'front' → the id of the pane last in the middle; 'density' → how close the panes
// stand (0 to 1); 'order' → the song ids in the order arranged by hand (songs not in it follow, in
// the order they were made); 'folded' → ids of albums shown as a single plate.

import { Feature, ui, time } from 'folio';
import { CHANGES } from './changes.js';
import { lineLength, LINE_TOP, nearest, within, spring, ease, restFor, slatAngle, parting, gapFor, slideOut, shareOf, posOf, arc, pullPath, depthOf, filterOf } from './blinds.js';
import { wordmark } from './logo.js';
import { units, moveUnit, moveInAlbum, moveInCollection, allAlbums, numbering, nextPlace } from './albums.js';
import { icon } from './icons.js';
import { HOLD_MS, SLOP, stepsFor } from './hold.js';
import { paneMenu, showTray, hideTray, trayHit, dropOn, library } from './organise.js';

const { el } = ui;
const mmss = (t) => { const s = Math.max(0, Math.round(t || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const densityName = (v) => (v < 0.25 ? 'Airy' : v < 0.6 ? 'Even' : v < 0.85 ? 'Close' : 'Packed');
const PERSPECTIVE = 2400;

export default class Home extends Feature {
  start() {
    this.m = this.use('material');
    this.player = this.use('player');
    this.query = '';
    this.pos = 0; this.vel = 0; this.target = 0;
    this.pulled = null;
    this.slats = [];
    // The album page: one album alone on Home (its id), or null for every song.
    this.focus = null;
    // One look for the whole app: rooms, menus and dialogs key their glass styling off this.
    document.documentElement.dataset.skin = 'panes';
    // Albums made before songs carried their place: number them once, in today's order.
    // Only albums with no numbers at all, so a partner's numbering that already arrived wins.
    this.storage.once('albumPlaces', () => {
      const numbered = new Set(this.m.rooms().filter((r) => Number.isFinite(r.album?.n)).map((r) => r.album.id));
      this.renumber(this.songOrder().filter((r) => r.album?.id && !numbered.has(r.album.id)));
    });
    this.add('settings', { id: 'look', title: 'Look', order: 5, render: () => this.lookSettings() });
    this.add('views', {
      id: 'home', label: 'Songs', icon: 'home', order: 10, start: true, hideTitle: true,
      mount: (container) => this.mount(container),
      render: () => this.draw(),
    });
    this.player?.onTick(() => this.ticks());
    document.addEventListener('keydown', (e) => this.key(e));
    // Coming back from a room, the row fades back in.
    let inRoom = location.hash.startsWith('#song-');
    window.addEventListener('hashchange', () => {
      const now = location.hash.startsWith('#song-');
      if (inRoom && !now) requestAnimationFrame(() => this.intro());
      inRoom = now;
    });
  }

  // ---- Building ----

  mount(container) {
    this.search = el('input', { type: 'search', class: 'hm-search', placeholder: 'Search songs and lyrics', 'aria-label': 'Search songs and lyrics',
      oninput: (e) => { this.query = e.target.value.trim().toLowerCase(); this.pulled = null; this.focus = null; this.draw(); this.jump(0); } });
    this.search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.openSearch(false); } });
    this.search.addEventListener('blur', () => { if (!this.query) this.root.classList.remove('searching'); });
    this.libBtn = el('button', { type: 'button', class: 'hm-ib hm-libbtn', title: 'Library: every collection, album and song as folders (L)', 'aria-label': 'Library', onclick: () => this.library() }, icon('library'), el('span', {}, 'Library'));
    this.row = el('div', { class: 'hm-row' });
    this.scene = el('div', { class: 'hm-scene', 'data-own-swipe': '' }, this.floorSvg(), this.row);
    this.info = el('div', { class: 'hm-info', 'aria-live': 'polite' });
    const nav = (dir, label) => el('button', { type: 'button', class: `hm-nav hm-${dir < 0 ? 'prev' : 'next'}`, 'aria-label': label, title: label,
      onclick: () => this.step(dir) });
    this.root = el('div', { class: 'hm' },
      el('header', { class: 'hm-top' },
        el('div', { class: 'hm-acts' },
          el('button', { type: 'button', class: 'hm-ib', title: 'Menu: account, settings, room files, about', 'aria-label': 'Menu', onclick: () => this.app.shell.openMenu() }, icon('menu'))),
        el('label', { class: 'hm-find' }, icon('search'), this.search,
          el('button', { type: 'button', class: 'hm-find-x', 'aria-label': 'Close the search', onclick: (e) => { e.preventDefault(); this.openSearch(false); } }, icon('close'))),
        el('button', { type: 'button', class: 'hm-ib hm-searchbtn', title: 'Search songs and lyrics (/)', 'aria-label': 'Search', onclick: () => this.openSearch(true) }, icon('search')),
        this.libBtn,
        el('div', { class: 'hm-brand' }, wordmark({ size: 38 }),
          el('button', { type: 'button', class: 'hm-ver', title: 'What\'s new', onclick: () => this.whatsNew() }, `v${this.app.config.version}`))),
      this.scene, nav(-1, 'Previous song (←)'), nav(1, 'Next song (→)'), this.info, this.scrollBar());
    container.append(this.root);
    this.wire();
    new ResizeObserver(() => { this.measure(); this.kick(); }).observe(this.scene);
  }

  // The scroll bar under the row: drag the thumb, or click the track to go there.
  scrollBar() {
    this.thumb = el('div', { class: 'hm-thumb' });
    this.track = el('div', { class: 'hm-track', role: 'scrollbar', 'aria-orientation': 'horizontal', 'aria-label': 'Move along the songs', tabindex: '-1' }, this.thumb);
    const at = (e) => {
      const r = this.track.getBoundingClientRect();
      const tw = this.thW || 0;
      return posOf((e.clientX - r.left - tw / 2) / Math.max(1, r.width - tw), this.panes?.length || 0);
    };
    this.track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.panes?.length) return;
      e.preventDefault(); e.stopPropagation();
      this.track.setPointerCapture(e.pointerId);
      this.track.classList.add('held');
      if (this.pulled != null) this.pull(null, false);
      this.target = at(e); this.kick();
      const mv = (ev) => { this.target = at(ev); this.kick(); };
      const up = () => {
        this.track.removeEventListener('pointermove', mv); this.track.removeEventListener('pointerup', up); this.track.removeEventListener('pointercancel', up);
        this.track.classList.remove('held');
        this.go(Math.round(this.target));
      };
      this.track.addEventListener('pointermove', mv); this.track.addEventListener('pointerup', up); this.track.addEventListener('pointercancel', up);
    });
    return el('div', { class: 'hm-scroll' }, this.track);
  }

  // Sizes read once per resize, not every frame.
  measure() {
    this.W = this.scene?.clientWidth || 1000;
    this.PW = this.parts?.[0]?.offsetWidth || this.PW || 400;
    if (this.track) {
      this.TW = this.track.clientWidth;
      this.thW = Math.max(28, this.TW / Math.max(1, this.panes?.length || 1));
      this.thumb.style.width = `${this.thW.toFixed(1)}px`;
    }
    this.drawFloor();
  }

  // The floor line: not straight, but the arc the panes glide along, seen in the same perspective,
  // so it runs under the foot of every pane.
  floorSvg() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'hm-floor'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<defs><linearGradient id="hm-floor-fade" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".22" stop-color="currentColor" stop-opacity="1"/><stop offset=".78" stop-color="currentColor" stop-opacity="1"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path fill="none" stroke="url(#hm-floor-fade)" stroke-width="1"/>';
    this.floorPath = svg.querySelector('path');
    return svg;
  }

  drawFloor() {
    const pane = this.parts?.[0];
    if (!this.floorPath || !pane) return;
    const W = this.W; const PW = this.PW;
    const H = pane.offsetHeight; const cy = pane.offsetTop + H / 2;
    // As in layout(): the same radius, the same offset, the same perspective.
    const R = Math.max(W * 0.3, PW * 1.05);
    const base = PW * 0.14;
    const pts = [];
    for (let t = -W * 1.6; t <= W * 1.6; t += W / 60) {
      const p = arc(t, R);
      const k = PERSPECTIVE / (PERSPECTIVE - p.z);
      pts.push(`${(W / 2 + (p.x + base) * k).toFixed(1)},${(cy + (H / 2) * k).toFixed(1)}`);
    }
    this.floorPath.setAttribute('d', `M${pts.join('L')}`);
  }

  // The panes in order, from the left: Unsorted, the songs in the order they were made (so the
  // row stays put while you work, and a new song stands at the right end), then Add a song.
  list() {
    const q = this.query;
    const songs = this.songOrder().filter((r) => !q || r.title.toLowerCase().includes(q) || this.m.items(r.id).some((i) => (i.text || '').toLowerCase().includes(q)));
    const out = [];
    if (q) { for (const r of songs) out.push({ type: 'song', room: r }); return out; } // a search shows songs only
    // The album screen: an opened album stands alone, its plate first, then only its songs.
    const focused = this.focus ? allAlbums(units(songs)).find((a) => a.id === this.focus) : null;
    if (this.focus && !focused) this.focus = null; // the album is gone
    if (focused) {
      out.push({ type: 'album', album: focused, folded: false, focus: true });
      focused.songs.forEach((r, k) => out.push({ type: 'song', room: r, album: focused, n: k + 1, last: k === focused.songs.length - 1 }));
      return out;
    }
    out.push({ type: 'unsorted', room: this.m.unsorted() });
    // Albums: a solid plate where the album's first song would stand, then its songs (unless the
    // album is folded into its plate).
    const folded = new Set(this.storage.get('folded', []));
    const album = (u, collection = null) => {
      const shut = folded.has(u.id);
      out.push({ type: 'album', album: u, folded: shut, collection });
      if (!shut) u.songs.forEach((r, k) => out.push({ type: 'song', room: r, album: u, n: k + 1, last: k === u.songs.length - 1 }));
    };
    for (const u of units(songs)) {
      if (u.kind === 'song') out.push({ type: 'song', room: u.room });
      else if (u.kind === 'album') album(u);
      else {
        // A collection: a thick block of albums, opening into them like an album opens into songs.
        const shut = folded.has(u.id);
        out.push({ type: 'collection', collection: u, folded: shut });
        if (!shut) u.albums.forEach((a) => album(a, u));
      }
    }
    out.push({ type: 'new' });
    return out;
  }

  // The songs in Home's order: as arranged by hand, then any others in the order they were made.
  songOrder() {
    const order = this.storage.get('order', []);
    const at = new Map(order.map((id, i) => [id, i]));
    return this.m.rooms().slice().sort((a, b) => {
      const ia = at.has(a.id) ? at.get(a.id) : Infinity; const ib = at.has(b.id) ? at.get(b.id) : Infinity;
      return ia !== ib ? ia - ib : (a.created || 0) - (b.created || 0);
    });
  }

  // ---- Albums ----

  albums() { return allAlbums(units(this.songOrder())); }
  collections() { return units(this.songOrder()).filter((u) => u.kind === 'collection'); }

  // Changes the collection on every album in it.
  setCollection(id, changes) {
    for (const r of this.m.rooms()) if (r.album?.collection?.id === id) this.m.updateRoom(r.id, { album: { ...r.album, collection: { ...r.album.collection, ...changes } } });
  }

  putInCollection(album, collection) {
    for (const r of album.songs) {
      const next = { ...r.album };
      if (collection) next.collection = { id: collection.id, title: collection.title }; else delete next.collection;
      this.m.updateRoom(r.id, { album: next });
    }
  }

  newCollection(album) {
    this.ask('New collection', 'Collection name', `"${album.title}" goes in first. Hold another album and drop it on the collection to add it.`, 'Make the collection', (title) => {
      this.putInCollection(album, { id: `co${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: title || 'Untitled collection' });
    });
  }

  removeCollection(c) {
    for (const a of c.albums) this.putInCollection(a, null);
    this.toast(`"${c.title}" is no longer a collection; its albums are still here.`);
  }

  shareMany(rooms, title) {
    const sync = this.use('sync');
    if (!sync?.shareMany) return this.toast('Sharing is switched off.');
    sync.shareMany(rooms.map((r) => r.id), title);
  }

  // A small dialog asking for one name.
  ask(title, label, hint, okLabel, done, value = '') {
    const d = ui.dialog({ title, size: 'box', className: 'hm-newsong', onClose: () => d.element.remove() });
    const name = el('input', { class: 'field', placeholder: label, maxlength: '120', 'aria-label': label, value });
    const go = () => { const v = name.value.trim(); d.close(); done(v); };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    d.setContent(hint ? el('p', { class: 'hint' }, hint) : null, name,
      el('div', { class: 'hm-confirm-row' }, el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancel'),
        el('button', { type: 'button', class: 'btn primary', onclick: go }, okLabel)));
    d.open();
    setTimeout(() => { name.focus(); name.select(); }, 50);
  }

  fold(albumId, shut) {
    const folded = new Set(this.storage.get('folded', []));
    if (shut ?? !folded.has(albumId)) folded.add(albumId); else folded.delete(albumId);
    this.storage.set('folded', [...folded]);
    this.draw();
    this.infoKey = null; this.drawInfo();
  }

  // Changes the album on every song in it (each song carries its album: see albums.js).
  setAlbum(albumId, changes) {
    for (const r of this.m.rooms()) if (r.album?.id === albumId) this.m.updateRoom(r.id, { album: { ...r.album, ...changes } });
  }

  putInAlbum(room, album) {
    if (!album) return this.m.updateRoom(room.id, { album: undefined });
    if (room.album?.id === album.id) return;
    const n = nextPlace(this.m.rooms(), album.id); // it joins at the end
    this.m.updateRoom(room.id, { album: { id: album.id, title: album.title, ...(album.cover ? { cover: album.cover } : {}), ...(album.collection ? { collection: { ...album.collection } } : {}), n } });
  }

  // Writes each album song's place (room.album.n) from the order given, so the order is carried
  // to whoever the album is shared with.
  renumber(rooms) {
    for (const [id, n] of numbering(rooms)) {
      const r = this.m.room(id);
      if (r?.album) this.m.updateRoom(id, { album: { ...r.album, n } });
    }
  }

  newAlbum(room) {
    const d = ui.dialog({ title: 'New album', size: 'box', className: 'hm-newsong', onClose: () => d.element.remove() });
    const name = el('input', { class: 'field', placeholder: 'Album name', maxlength: '80', 'aria-label': 'Album name' });
    const go = () => {
      const title = name.value.trim() || 'Untitled album';
      const id = `al${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      d.close();
      this.putInAlbum(room, { id, title });
    };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    d.setContent(el('p', { class: 'hint' }, `"${room.title}" goes in first. Hold another song and drop it on the album to add it.`), name,
      el('div', { class: 'hm-confirm-row' }, el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancel'),
        el('button', { type: 'button', class: 'btn primary', onclick: go }, 'Make the album')));
    d.open();
    setTimeout(() => name.focus(), 50);
  }

  chooseCover(album) {
    const input = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      const blob = await coverImage(file);
      const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      await this.m.putMedia(id, blob);
      this.setAlbum(album.id, { cover: id });
      this.toast('Cover set.');
    });
    document.body.append(input);
    input.click();
  }

  removeAlbum(album) {
    for (const r of album.songs) this.m.updateRoom(r.id, { album: undefined });
    this.toast(`"${album.title}" is no longer an album; its songs are still here.`);
  }

  shareAlbum(album) {
    const sync = this.use('sync');
    if (!sync?.shareMany) return this.toast('Sharing is switched off.');
    sync.shareMany(album.songs.map((r) => r.id), album.title);
  }

  // ---- Search ----

  // On a phone the search is a button; it opens into a field across the top.
  openSearch(on) {
    this.root.classList.toggle('searching', on);
    if (on) { this.search.focus(); return; }
    if (this.query) { this.search.value = ''; this.query = ''; this.draw(); }
    this.search.blur();
  }

  // ---- Arranging ----

  // Moves the song in front one place left or right; it stays in front.
  moveSong(dir) {
    const i = nearest(this.target, this.panes.length);
    const p = this.panes[i];
    if (p?.type !== 'song' && p?.type !== 'album' && p?.type !== 'collection') return;
    const list = units(this.songOrder());
    // A song in an album moves within it, an album in a collection within that; anything loose
    // (a song, an album, a collection) moves along the row.
    const ids = p.type === 'collection' ? moveUnit(list, (u) => u.kind === 'collection' && u.id === p.collection.id, dir)
      : p.type === 'album' && p.collection ? moveInCollection(list, p.album.id, dir)
      : p.type === 'album' ? moveUnit(list, (u) => u.kind === 'album' && u.id === p.album.id, dir)
      : p.album ? moveInAlbum(list, p.room.id, dir)
        : moveUnit(list, (u) => u.kind === 'song' && u.room.id === p.room.id, dir);
    if (!ids) return false;
    this.storage.set('order', ids);
    this.renumber(ids.map((id) => this.m.room(id)).filter(Boolean));
    this.draw();
    this.infoKey = null;
    this.drawInfo();
    return true;
  }

  confirmDelete(room) {
    const d = ui.dialog({ title: 'Delete this song?', size: 'box', className: 'hm-confirm', onClose: () => d.element.remove() });
    d.setContent(el('div', { class: 'hm-confirm-body' },
      el('p', {}, `"${room.title}" and everything in it will be deleted on this device${room.shared ? ' and for everyone it is shared with' : ''}. This can't be undone.`),
      el('div', { class: 'hm-confirm-row' },
        el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancel'),
        el('button', { type: 'button', class: 'btn danger', onclick: () => { d.close(); this.m.removeRoom(room.id); this.toast(`"${room.title}" deleted.`); this.infoKey = null; this.drawInfo(); } }, 'Delete'))));
    d.open();
  }

  confirmDeleteMany(rooms, done) {
    if (rooms.length === 1) return this.confirmDelete(rooms[0]);
    const shared = rooms.some((r) => r.shared);
    const d = ui.dialog({ title: `Delete ${rooms.length} songs?`, size: 'box', className: 'hm-confirm', onClose: () => d.element.remove() });
    d.setContent(el('div', { class: 'hm-confirm-body' },
      el('p', {}, `${rooms.map((r) => `"${r.title}"`).join(', ')} and everything in them will be deleted on this device${shared ? ', and the shared ones for everyone they are shared with' : ''}. This can't be undone.`),
      el('div', { class: 'hm-confirm-row' },
        el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancel'),
        el('button', { type: 'button', class: 'btn danger', onclick: () => { d.close(); for (const r of rooms) this.m.removeRoom(r.id); this.toast(`${rooms.length} songs deleted.`); this.infoKey = null; this.drawInfo(); done?.(); } }, 'Delete'))));
    d.open();
  }

  draw() {
    if (!this.row || this.dragging) return;
    const keepPulled = this.pulled != null ? this.key_(this.panes?.[this.pulled]) : null;
    const was = this.key_(this.panes?.[nearest(this.target, this.panes?.length || 0)]);
    const old = new Map((this.slats || []).map((s) => [s.key, s]));
    this.panes = this.list();
    this.parts = this.panes.map((p, i) => this.pane(p, i));
    this.u = this.spacing(this.panes);
    this.root.classList.toggle('focused', !!this.focus);
    this.drawBanner();
    // Each slat keeps its motion across redraws, so a change never makes the row jump.
    this.slats = this.panes.map((p, i) => {
      const k = this.key_(p); const o = old.get(k);
      return { key: k, node: this.parts[i], lift: o?.lift ?? 0, pull: o?.pull ?? 0, hover: false, shown: o?.shown ?? 1 };
    });
    this.row.replaceChildren(...this.parts);
    if (this.held) this.parts[this.heldIndex()]?.classList.add('lifted');
    this.measure();
    if (!this.panes.length) this.row.replaceChildren(el('p', { class: 'hm-none' }, `No song matches "${this.query}".`));
    if (!this.query) {
      const want = was || this.storage.get('front', null);
      const i = this.panes.findIndex((p) => this.key_(p) === want);
      if (!this.drawn) { this.pos = this.target = i >= 0 ? i : Math.max(0, this.panes.length - (this.query ? 1 : 2)); } // the newest song
      else if (i >= 0) this.target = i;
    }
    if (!this.query && !this.m.rooms().length) this.target = this.pos = this.panes.length - 1; // nothing yet: face Add a song
    this.target = within(this.target, this.panes.length);
    this.pulled = keepPulled ? this.panes.findIndex((p) => this.key_(p) === keepPulled) : null;
    if (this.pulled === -1) this.pulled = null;
    for (const [i, s] of this.slats.entries()) s.node.classList.toggle('pulled', i === this.pulled);
    const first = !this.drawn || this.root.classList.contains('leaving');
    this.drawn = true;
    if (first) this.intro(); else this.kick();
    this.drawInfo();
    this.ticks(); // a redrawn pane shows at once whether its draft is playing
  }

  // Where each pane stands along the row, in steps: an open album keeps its songs together, apart
  // from the songs around it.
  spacing(panes) {
    const u = [];
    let at = 0;
    for (const [i, p] of panes.entries()) {
      const prev = panes[i - 1];
      let step = i ? 1 : 0;
      if (i && !this.focus) {
        if (p.type === 'album' && !p.folded) step += 1.1; // a gap before the bay
        if (p.album && prev && (prev.album === p.album || prev.album?.id === p.album.id || (prev.type === 'album' && prev.album.id === p.album.id))) step = 0.85; // closer inside
        if (prev?.last && !p.album) step += 1.1; // and after it
      }
      at += step;
      u.push(at);
    }
    return u;
  }

  // Interpolated row coordinate at a fractional position.
  uAt(pos) {
    const u = this.u || [];
    if (!u.length) return pos;
    const k = Math.max(0, Math.min(u.length - 1, Math.floor(pos)));
    const f = pos - k;
    if (k >= u.length - 1) return u[u.length - 1] + (pos - (u.length - 1));
    if (pos < 0) return u[0] + pos;
    return u[k] + (u[k + 1] - u[k]) * f;
  }

  // The album page's own line: back to every song, and the album's name.
  drawBanner() {
    if (!this.banner) {
      this.banner = el('div', { class: 'hm-banner' });
      this.root.append(this.banner);
    }
    const a = this.focus ? this.panes.find((p) => p.type === 'album')?.album : null;
    this.banner.hidden = !a;
    if (!a) return;
    this.banner.replaceChildren(
      el('button', { type: 'button', class: 'hm-back', onclick: () => this.setFocus(null) }, '‹ All songs'),
      el('b', {}, a.title), el('span', {}, `Album · ${a.songs.length} songs`));
  }

  setFocus(id) {
    if (id && this.query) { this.search.value = ''; this.query = ''; }
    this.focus = id;
    this.pulled = null;
    this.draw();
    this.jump(id ? 1 : this.panes.findIndex((p) => p.type === 'album'));
  }

  key_(p) { return p ? (p.type === 'album' ? `album:${p.album.id}` : p.type === 'collection' ? `collection:${p.collection.id}` : p.room?.id || p.type) : null; }

  pane(p, i) {
    if (p.type === 'new') {
      return el('div', { class: 'hm-pane t-new', 'data-i': i },
        el('div', { class: 'hm-glass' }, el('div', { class: 'hm-fog', 'aria-hidden': 'true' }),
          el('div', { class: 'hm-addin' }, el('span', { class: 'hm-plus' }, icon('plus')), el('b', {}, 'Add a song'), el('small', {}, 'The end of the row'))));
    }
    if (p.type === 'album') return this.albumPlate(p, i);
    if (p.type === 'collection') return this.collectionBlock(p, i);
    const room = p.room;
    const items = this.m.items(room.id).filter((x) => !x.binned);
    const unsorted = p.type === 'unsorted';
    const f = room.finished;

    // On the pane's very edge: the draft's play-line, starting 20% down, as long as the song (log
    // scale), with a triangle on top that plays the latest draft. A song with no draft yet shows a
    // grey triangle and a line fading out halfway down.
    let play = null;
    if (!unsorted) {
      play = el('button', { type: 'button', class: 'hm-play', disabled: !f,
        'aria-label': f ? `Play the draft of ${room.title}` : `${room.title} has no draft yet`,
        title: f ? `Play the draft: ${f.name} (Space)` : 'No draft yet: add a finished track in the room',
        onclick: (e) => { e.stopPropagation(); if (f) this.playDraft(room); } });
      play.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    const sec = f?.seconds || 0; // the draft's own length, not the time scale
    const pin = unsorted ? null : el('div', { class: `hm-pin${f ? ' has-draft' : ' no-draft'}`, title: f ? (sec ? `${mmss(sec)} long` : 'The draft') : 'No draft yet',
      style: `--top:${LINE_TOP * 100}%;--h:${((f ? lineLength(sec) : 0.3) * 100).toFixed(1)}%` },
      play, el('div', { class: 'hm-line' }), f && sec ? el('small', {}, mmss(sec)) : null);

    // The face: shown only once the pane is pulled out.
    let face;
    if (unsorted) {
      face = el('div', { class: 'hm-face' },
        el('div', { class: 'hm-loosen' }, el('b', {}, String(items.length)), el('span', {}, items.length === 1 ? 'loose idea' : 'loose ideas')),
        el('div', { class: 'hm-quick' },
          this.quick('mic', 'Record an idea', () => this.capture('memo'), 'hm-rec'),
          this.quick('note', 'Jot it down', () => this.capture('words'))),
        el('p', { class: 'hm-hint' }, 'Click again to open and sort them into songs.'));
    } else {
      const lyr = items.filter((x) => (x.kind === 'lyrics' || x.kind === 'words') && (x.text || '').trim())
        .sort((a, b) => (b.kind === 'lyrics') - (a.kind === 'lyrics') || (this.m.anchorTime(a) ?? 1e9) - (this.m.anchorTime(b) ?? 1e9))
        .flatMap((x) => x.text.split('\n').filter((l) => l.trim()).slice(0, 2)).slice(0, 4);
      const tags = (room.tags || []).map((t) => el('span', { class: 'hm-tag', style: `--tc:${t.color}` }, t.name));
      const mini = this.use('room')?.miniature?.(room.id) || null;
      const counts = { memo: 0, lyrics: 0, words: 0, picture: 0 };
      for (const x of items) counts[x.kind] = (counts[x.kind] || 0) + 1;
      const names = { memo: 'recording', lyrics: 'lyric', words: 'note', picture: 'picture' };
      const tints = el('div', { class: 'hm-tints', role: 'group', 'aria-label': 'Song colour' },
        [null, ...(this.m.ROOM_TINTS || [])].map((c) => {
          const b = el('button', { type: 'button', class: `hm-tint${(room.color || null) === c ? ' on' : ''}${c ? '' : ' none'}`, style: c ? `--c:${c}` : null,
            title: c ? 'Colour this song' : 'Clear glass', 'aria-label': c ? `Colour ${c}` : 'Clear glass',
            onclick: (e) => { e.stopPropagation(); this.m.updateRoom(room.id, { color: c }); } });
          b.addEventListener('pointerdown', (e) => e.stopPropagation());
          return b;
        }));
      face = el('div', { class: 'hm-face' },
        tags.length ? el('div', { class: 'hm-tags' }, tags) : null,
        lyr.length ? el('div', { class: 'hm-lines' }, lyr.map((l) => el('p', {}, l))) : null,
        mini ? el('div', { class: 'hm-mini' }, mini) : el('div', { class: 'hm-mini hm-empty' }, el('span', {}, 'An empty room')),
        el('div', { class: 'hm-counts' }, ...Object.entries(counts).filter(([, n]) => n).map(([k, n]) => el('span', { class: `k-${k}` }, el('i'), `${n} ${names[k]}${n === 1 ? '' : 's'}`))),
        tints);
    }
    const node = el('div', { class: `hm-pane t-${p.type}${room.color ? ' tinted' : ''}${p.album ? ' in-album' : ''}${p.last ? ' album-end' : ''}`, 'data-i': i, 'data-room': room.id, style: room.color ? `--tint:${room.color}` : null },
      el('div', { class: 'hm-glass' }, el('div', { class: 'hm-fog', 'aria-hidden': 'true' }),
        el('h2', { class: 'hm-name' }, unsorted ? 'Unsorted' : room.title),
        p.n ? el('span', { class: 'hm-tn', 'aria-hidden': 'true' }, String(p.n).padStart(2, '0')) : null,
        face), pin);
    node.play = play;
    return node;
  }

  // An album: a solid, dark plate (dark comes in through albums; light stays with the songs being
  // made), its cover on the face, its edge standing proud of the glass around it.
  albumPlate(p, i) {
    const a = p.album;
    const cover = el('div', { class: 'hm-cover' });
    if (a.cover) this.m.mediaUrl(a.cover).then((u) => { if (u) cover.style.backgroundImage = `url("${u}")`; });
    const act = (label, fn, cls = '') => { const btn = el('button', { type: 'button', class: `hm-q ${cls}`, onclick: (e) => { e.stopPropagation(); fn(); } }, label); btn.addEventListener('pointerdown', (e) => e.stopPropagation()); return btn; };
    const n = a.songs.length;
    const face = el('div', { class: 'hm-face hm-aface' },
      el('div', { class: 'hm-acount' }, `${n} song${n === 1 ? '' : 's'}`),
      el('ol', { class: 'hm-alist' }, a.songs.slice(0, 8).map((r) => el('li', {}, r.title))),
      el('div', { class: 'hm-quick' },
        p.focus ? act('Back to every song', () => this.setFocus(null)) : act('Album page', () => this.setFocus(a.id)),
        p.focus ? null : act(p.folded ? 'Unfold in the row' : 'Fold into one plate', () => this.fold(a.id)),
        act('Share the album', () => this.shareAlbum(a)),
        act('Save as a file', () => this.saveFile(a.songs, a.title, 'album')),
        act(a.cover ? 'Change cover' : 'Choose a cover', () => this.chooseCover(a))));
    const node = el('div', { class: `hm-pane t-album${p.folded ? ' folded' : ''}${a.cover ? ' has-cover' : ''}`, 'data-i': i, 'data-album': a.id },
      el('div', { class: 'hm-glass hm-plate' }, cover, el('div', { class: 'hm-shade' }),
        el('h2', { class: 'hm-name' }, a.title), face),
      el('div', { class: 'hm-stack', 'aria-hidden': 'true' }));
    node.play = null;
    return node;
  }

  // A collection: a much thicker block, its depth showing as the stacked edges of its albums.
  collectionBlock(p, i) {
    const c = p.collection;
    const act = (label, fn) => { const btn = el('button', { type: 'button', class: 'hm-q', onclick: (e) => { e.stopPropagation(); fn(); } }, label); btn.addEventListener('pointerdown', (e) => e.stopPropagation()); return btn; };
    const songs = c.albums.flatMap((a) => a.songs);
    const covers = el('div', { class: 'hm-ccovers' }, c.albums.slice(0, 4).map((a) => {
      const t = el('i', { title: a.title });
      if (a.cover) this.m.mediaUrl(a.cover).then((u) => { if (u) t.style.backgroundImage = `url("${u}")`; });
      return t;
    }));
    const face = el('div', { class: 'hm-face hm-aface' },
      covers,
      el('div', { class: 'hm-acount' }, `${c.albums.length} album${c.albums.length === 1 ? '' : 's'} · ${songs.length} song${songs.length === 1 ? '' : 's'}`),
      el('ol', { class: 'hm-alist' }, c.albums.slice(0, 8).map((a) => el('li', {}, a.title))),
      el('div', { class: 'hm-quick' },
        act(p.folded ? 'Open the collection' : 'Fold into one block', () => this.fold(c.id)),
        act('Share the collection', () => this.shareMany(songs, c.title)),
        act('Save as a file', () => this.saveFile(songs, c.title, 'collection'))));
    const node = el('div', { class: `hm-pane t-collection${p.folded ? ' folded' : ''}`, 'data-i': i, 'data-collection': c.id, style: `--depth:${Math.min(34, 14 + c.albums.length * 5)}px` },
      el('div', { class: 'hm-block-side', 'aria-hidden': 'true' }),
      el('div', { class: 'hm-glass hm-plate hm-block' }, el('div', { class: 'hm-shade' }), el('h2', { class: 'hm-name' }, c.title), face));
    node.play = null;
    return node;
  }

  // ---- The Library: the plain folder tree ----

  // Goes to a pane by its key, opening the album and collection it is in first.
  reveal(key, { pull = false } = {}) {
    if (this.query) { this.search.value = ''; this.query = ''; this.root.classList.remove('searching'); }
    this.focus = null;
    const list = units(this.songOrder());
    const folded = new Set(this.storage.get('folded', []));
    const open = (id) => folded.delete(id);
    for (const u of list) {
      if (u.kind === 'collection') {
        if (key === `collection:${u.id}`) continue;
        for (const a of u.albums) {
          if (key === `album:${a.id}`) open(u.id);
          if (a.songs.some((r) => r.id === key)) { open(u.id); open(a.id); }
        }
      } else if (u.kind === 'album' && u.songs.some((r) => r.id === key)) open(u.id);
    }
    this.storage.set('folded', [...folded]);
    this.draw();
    const i = this.panes.findIndex((p) => this.key_(p) === key);
    if (i < 0) return;
    if (pull) this.pull(i); else this.go(i);
  }

  library() { if (this.held) return; this.openSearch(false); library(this); }

  saveFile(rooms, title, kind) {
    const rf = this.use('roomfile');
    if (!rf?.saveMany) return this.toast('Room files are switched off.');
    rf.saveMany(rooms.map((r) => r.id), title, kind);
  }

  quick(ic, label, fn, cls = '') {
    const b = el('button', { type: 'button', class: `hm-q ${cls}`, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(ic), label);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    return b;
  }

  drawInfo() {
    const i = this.pulled ?? nearest(this.target, this.panes?.length || 0);
    const p = this.panes?.[i];
    const k = p ? `${this.key_(p)}:${this.pulled === i}` : '';
    if (k === this.infoKey) return;
    this.infoKey = k;
    let parts = [];
    if (p?.type === 'new') parts = [el('b', {}, 'Add a song'), el('span', {}, 'Click the last pane, or press Enter')];
    else if (p?.type === 'collection') { const n = p.collection.albums.length; parts = [el('b', {}, p.collection.title), el('span', {}, `Collection · ${n} album${n === 1 ? '' : 's'}${p.folded ? ' · folded' : ''}`)]; }
    else if (p?.type === 'album') { const n = p.album.songs.length; parts = [el('b', {}, p.album.title), el('span', {}, `Album · ${n} song${n === 1 ? '' : 's'}${p.folded ? ' · folded' : ''}`)]; }
    else if (p?.type === 'unsorted') { const n = this.m.items(p.room.id).length; parts = [el('b', {}, 'Unsorted'), el('span', {}, `${n} loose idea${n === 1 ? '' : 's'}`)]; }
    else if (p) {
      const room = p.room; const method = this.m.method(room.method);
      parts = [el('b', {}, room.title), el('span', {}, [p.album ? `In ${p.album.title}` : method?.name, `worked on ${time.ago ? time.ago(room.updated) : new Date(room.updated).toLocaleDateString()}`, room.shared ? 'shared' : null].filter(Boolean).join(' · '))];
    }
    const tap = window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
    const again = p?.type === 'album' ? (p.focus ? `${tap} again for every song` : `${tap} again for the album page`) : p?.type === 'collection' ? (p.folded ? `${tap} again to open the collection` : `${tap} again to fold it`) : `${tap} again to open`;
    const movable = p && (p.type === 'song' || p.type === 'album' || p.type === 'collection') && !this.query;
    const hint = this.pulled === i ? again : `${tap} to pull out${movable ? ' · hold to move' : ''}`;
    const line = el('div', { class: 'hm-info-line' }, parts, p && p.type !== 'new' ? el('small', {}, hint) : null);
    // The words cross-fade rather than snap.
    for (const old of [...this.info.children]) { old.classList.add('out'); setTimeout(() => old.remove(), 260); }
    this.info.append(line);
  }

  // ---- Motion ----

  // Starts the animation loop if it isn't running.
  kick() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  frame(t) {
    this.raf = null;
    const dt = Math.min(0.034, Math.max(0.001, (t - this.last) / 1000));
    this.last = t;
    const n = this.panes?.length || 0;
    if (!this.dragging) {
      const s = spring(this.pos, this.vel, this.target, dt);
      this.pos = s.x; this.vel = s.v;
    }
    let busy = this.dragging || Math.abs(this.target - this.pos) > 0.0005 || Math.abs(this.vel) > 0.005;
    for (const [i, s] of this.slats.entries()) {
      const lift = s.hover && i !== this.pulled ? 1 : 0;
      const pull = i === this.pulled ? 1 : 0;
      s.lift = ease(s.lift, lift, 16, dt);
      s.pull = ease(s.pull, pull, 9, dt);
      s.shown = ease(s.shown, 1, 5, dt);
      if (Math.abs(s.lift - lift) > 0.002 || Math.abs(s.pull - pull) > 0.002 || 1 - s.shown > 0.002) busy = true;
    }
    this.layout();
    if (n && Math.round(this.pos) !== this.lastFront) { this.lastFront = Math.round(this.pos); this.drawInfo(); }
    if (busy) this.raf = requestAnimationFrame((tt) => this.frame(tt));
  }

  // Places every slat for the current motion state.
  layout() {
    if (!this.slats.length) return;
    const W = this.W || 1000;
    const PW = this.PW || 400;
    const gap = gapFor(this.storage.get('density', 0.5), PW);
    const at = this.pulled;
    const P = at != null ? this.slats[at]?.pull || 0 : 0;
    // The front pane stands a little right of the middle; pulled, it comes left, over the others,
    // to the middle.
    const base = PW * 0.14;
    const R = Math.max(W * 0.3, PW * 1.05); // drawFloor uses the same
    const n = this.slats.length;
    const dof = this.storage.get('dof', true) !== false;
    for (const [i, s] of this.slats.entries()) {
      const d = (this.u ? this.u[i] : i) - this.uAt(this.pos);
      const path = pullPath(s.pull);
      const a = slatAngle({ pulled: path.turn });
      const place = arc(d * gap + parting(i, at, P, PW), R);
      let x = place.x + base;
      let z = place.z;
      if (i === at) {
        x = x * (1 - path.move);
        z = z * (1 - path.move) + PW * 0.3 * path.move;
      }
      const off = Math.abs(x) > W / 2 + PW * 1.2;
      if (off !== s.off) { s.node.style.visibility = off ? 'hidden' : ''; s.off = off; }
      if (off) continue;
      // Hovered, the pane slides a little out along its own face toward you; pulled, further.
      const out = slideOut(s.lift * (1 - s.pull), PW) + path.along * PW;
      const t = `perspective(${PERSPECTIVE}px) translate3d(${x.toFixed(1)}px, ${(-path.move * 24).toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${a.toFixed(2)}deg) translateX(${out.toFixed(1)}px)`;
      if (t !== s.t) { s.node.style.transform = t; s.t = t; }
      // Nearer the edges of the window the glass hazes, as depth does in a photograph. Set as the
      // pane's own opacity (one composited value), not a variable every child would restyle on.
      // With depth on, the fog does the work, so the edges fade less (a see-through pane would let
      // the ones behind show again).
      const op = ((1 - Math.min(dof ? 0.25 : 0.55, Math.max(0, (Math.abs(x) - PW * 0.4) / W))) * s.shown).toFixed(3);
      if (op !== s.op) { s.node.style.opacity = op; s.op = op; }
      // Depth of field: what is written on panes away from the front softens (blinds.js says how
      // much), so it stops competing with the names; the names themselves stay sharp on every
      // pane. The string changes only at quarter-pixel steps, so the style is rarely touched.
      const depth = dof ? depthOf(d, s.pull) : null;
      const fl = depth ? filterOf(depth) : '';
      if (fl !== s.fl) { s.face ??= s.node.querySelector('.hm-face'); if (s.face) s.face.style.filter = fl; s.fl = fl; }
      // Fog: further back, the glass turns milky and nearly solid, so the panes stacked behind it
      // stop showing through. One layer's opacity: composited, not repainted.
      const fog = depth ? String(depth.fog) : '0';
      if (fog !== s.fogV) { s.fog ??= s.node.querySelector('.hm-fog'); if (s.fog) s.fog.style.opacity = fog; s.fogV = fog; }
      // Each pane's near left edge stands in front of the far right edge of the one before, so later
      // panes are drawn over earlier ones. A pulled pane goes on top only once it has slid out from
      // under its neighbour, so nothing jumps.
      const zi = String(i === at && s.pull > 0.3 ? 5000 : i + 1);
      if (zi !== s.zi) { s.node.style.zIndex = zi; s.zi = zi; }
    }
    if (this.thumb) {
      this.thumb.style.transform = `translateX(${(shareOf(this.pos, n) * ((this.TW || 0) - (this.thW || 0))).toFixed(1)}px)`;
    }
  }

  // Moves the row to pane i (springing there).
  go(i) {
    const n = this.panes?.length || 0;
    if (!n) return;
    this.target = nearest(i, n);
    if (this.pulled != null && this.pulled !== this.target) this.pull(null, false);
    const p = this.panes[this.target];
    if (p && p.type !== 'new') this.storage.set('front', this.key_(p));
    this.drawInfo();
    this.kick();
  }

  // Next / back. With a song pulled out, the next song comes out in its place (the add-a-song
  // pane is only stepped to, never pulled).
  step(dir) {
    const n = this.panes?.length || 0;
    if (!n) return;
    const j = nearest((this.pulled ?? nearest(this.target, n)) + dir, n);
    if (this.pulled != null && this.panes[j]?.type !== 'new') this.pull(j);
    else this.go(j);
  }

  jump(i) { this.target = this.pos = nearest(i, this.panes?.length || 0); this.vel = 0; this.kick(); }

  pull(i, move = true) {
    if (this.pulled != null) this.parts[this.pulled]?.classList.remove('pulled');
    this.pulled = i;
    if (i != null) { this.parts[i]?.classList.add('pulled'); if (move) this.go(i); }
    this.drawInfo();
    this.kick();
  }

  // The row fades in: on first showing, and coming back from a room.
  intro() {
    for (const s of this.slats) { s.shown = 0; s.pull = 0; s.lift = 0; }
    this.pulled = null;
    for (const node of this.parts || []) node.classList.remove('pulled');
    this.vel = 0;
    this.root?.classList.remove('leaving');
    this.drawInfo();
    this.kick();
  }

  // ---- Input ----

  wire() {
    const sc = this.scene;
    sc.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || this.held) return;
      const pane = e.target.closest('.hm-pane');
      const start = { x: e.clientX, y: e.clientY, pos: this.pos };
      let moved = false; let last = { x: e.clientX, t: performance.now() };
      sc.setPointerCapture(e.pointerId);
      this.lastPointer = e.pointerType;
      const unit = () => gapFor(this.storage.get('density', 0.5), this.parts[0]?.offsetWidth || 400);
      // Held still, a song, album or collection lifts off the row (organising starts here).
      const i0 = pane ? Number(pane.dataset.i) : -1;
      const holdable = !this.query && ['song', 'album', 'collection'].includes(this.panes[i0]?.type);
      let held = false;
      const timer = holdable ? setTimeout(() => { if (!moved) { held = true; this.liftStart(i0, start); } }, HOLD_MS) : null;
      const mv = (ev) => {
        if (held) { this.liftMove(ev, start); return; }
        const dx = ev.clientX - start.x;
        if (!moved && Math.hypot(dx, ev.clientY - start.y) > SLOP) clearTimeout(timer);
        if (!moved && Math.abs(dx) < 5) return;
        clearTimeout(timer);
        if (!moved) { moved = true; this.dragging = true; if (this.pulled != null) this.pull(null, false); sc.classList.add('dragging'); }
        const now = performance.now();
        const v = -((ev.clientX - last.x) / unit()) / Math.max(0.001, (now - last.t) / 1000);
        this.vel = this.vel * 0.6 + v * 0.4; // smoothed speed, panes per second
        last = { x: ev.clientX, t: now };
        this.pos = within(start.pos - dx / unit(), this.panes.length, 0.6);
        this.kick();
      };
      const up = (ev) => {
        sc.removeEventListener('pointermove', mv); sc.removeEventListener('pointerup', up); sc.removeEventListener('pointercancel', up);
        clearTimeout(timer);
        if (held) { this.liftEnd(ev); return; }
        sc.classList.remove('dragging');
        if (moved) {
          this.dragging = false;
          if (performance.now() - last.t > 90) this.vel *= 0.2; // held still before letting go
          this.go(restFor(this.pos, this.vel, this.panes.length));
          return;
        }
        if (ev.type !== 'pointerup') return;
        if (!pane) { if (this.pulled != null) this.pull(null); return; }
        const i = Number(pane.dataset.i);
        if (this.panes[i]?.type === 'new') { this.go(i); this.create(); return; }
        if (i === this.pulled) this.openPane(i); else this.pull(i);
      };
      sc.addEventListener('pointermove', mv); sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);
    });
    // While a pane is held, the finger moves it, never the page.
    sc.addEventListener('touchmove', (e) => { if (this.held && e.cancelable) e.preventDefault(); }, { passive: false });
    // Right-click opens a pane's menu. (A long press on a phone is the hold, not this.)
    sc.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.lastPointer !== 'mouse' && this.lastPointer != null && e.pointerType !== 'mouse') return;
      const pane = e.target.closest('.hm-pane');
      if (pane) paneMenu(this, Number(pane.dataset.i), { x: e.clientX, y: e.clientY });
    });
    sc.addEventListener('pointerover', (e) => this.hover(e.target.closest('.hm-pane'), true));
    sc.addEventListener('pointerout', (e) => { const p = e.target.closest('.hm-pane'); if (p && !p.contains(e.relatedTarget)) this.hover(p, false); });
    sc.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const unit = gapFor(this.storage.get('density', 0.5), this.parts[0]?.offsetWidth || 400) * 1.4;
      if (this.pulled != null) this.pull(null, false);
      this.target = within(this.target + d / unit, this.panes.length, 0.3);
      this.kick();
      clearTimeout(this.wheelT);
      this.wheelT = setTimeout(() => this.go(Math.round(this.target)), 160);
    }, { passive: false });
  }

  // ---- Holding a pane ----

  heldIndex() { return this.held ? this.panes.findIndex((p) => this.key_(p) === this.held.key) : -1; }

  liftStart(i, start) {
    const p = this.panes[i];
    if (!p) return;
    if (this.pulled != null) this.pull(null, false);
    this.go(i);
    // One place along the row is the distance between this pane and its neighbour on the screen.
    const a = this.parts[i]?.getBoundingClientRect(); const b = (this.parts[i + 1] || this.parts[i - 1])?.getBoundingClientRect();
    const unit = a && b ? Math.max(36, Math.abs(b.left - a.left)) : 60;
    this.held = { key: this.key_(p), used: 0, moved: false, unit, x: start.x, y: start.y };
    for (const s of this.slats) s.hover = false;
    navigator.vibrate?.(12);
    this.root.classList.add('holding');
    this.parts[i]?.classList.add('lifted');
    showTray(this, p);
    this.kick();
  }

  liftMove(ev, start) {
    const h = this.held;
    if (!h) return;
    h.x = ev.clientX; h.y = ev.clientY;
    const dx = ev.clientX - start.x; const dy = ev.clientY - start.y;
    const unit = h.unit;
    if (Math.hypot(dx, dy) > SLOP) h.moved = true;
    const node = this.parts[this.heldIndex()];
    node?.style.setProperty('--ly', `${Math.max(-60, Math.min(dy, window.innerHeight * 0.4)).toFixed(0)}px`);
    // Over the tray the pane is being dropped, not moved.
    if (trayHit(this, ev.clientX, ev.clientY)) { this.edgeStep(0); return; }
    // Held near either edge of the window, it keeps moving that way, a place at a time.
    const edge = Math.min(48, window.innerWidth * 0.1);
    this.edgeStep(ev.clientX < edge ? -1 : ev.clientX > window.innerWidth - edge ? 1 : 0);
    let n = stepsFor(dx, unit, h.used);
    while (n !== 0) {
      const dir = Math.sign(n);
      if (!this.moveSong(dir)) { h.used = stepsFor(dx, unit, 0); break; }
      h.used += dir; n -= dir; h.shifted = true;
    }
  }

  edgeStep(dir) {
    const h = this.held;
    if (!h || h.edge === dir) return;
    h.edge = dir;
    clearInterval(h.timer);
    if (dir) h.timer = setInterval(() => { if (this.held === h && this.moveSong(dir)) { h.moved = true; h.shifted = true; } }, 420);
  }

  liftEnd(ev) {
    const h = this.held;
    if (!h) return;
    clearInterval(h.timer);
    const hit = ev.type === 'pointerup' ? trayHit(this, ev.clientX, ev.clientY) : null;
    const i = this.heldIndex();
    const node = this.parts[i];
    this.held = null;
    this.root.classList.remove('holding');
    node?.classList.remove('lifted');
    node?.style.removeProperty('--ly');
    hideTray(this);
    if (hit) dropOn(this, hit);
    else if (!h.moved && ev.type === 'pointerup' && i >= 0) paneMenu(this, i); // held and let go

  }

  hover(node, on) {
    if (!node || this.dragging) return;
    const s = this.slats[Number(node.dataset.i)];
    if (s && s.hover !== on) { s.hover = on; this.kick(); }
  }

  key(e) {
    if (!this.root?.isConnected || !this.root.getClientRects().length || this.use('room')?.current || document.querySelector('dialog[open]') || this.sheet || this.held) return;
    if (e.target.matches?.('input, textarea, select, [contenteditable]')) { if (e.key === 'Escape') e.target.blur(); return; }
    // Space never also presses the button that happens to have focus.
    if (e.key === ' ' && e.target.matches?.('button')) e.target.blur();
    const n = this.panes?.length || 0;
    const f = this.pulled ?? nearest(this.target, n);
    const step = (dir) => this.step(dir);
    // Alt+← / → moves the song in front along the row (or within its album); the context-menu key opens its menu.
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); if (this.pulled != null) this.pull(null, false); this.moveSong(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = this.parts[f]?.getBoundingClientRect(); paneMenu(this, f, r ? { x: r.left + r.width / 2, y: r.top + r.height / 3 } : null); return; }
    if (e.key === 'l' || e.key === 'L') { if (e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); this.library(); return; }
    if (e.key === 'Escape' && this.pulled != null) this.pull(null);
    else if (e.key === 'Escape' && this.focus) this.setFocus(null);
    else if (e.key === 'Enter') { if (this.panes[f]?.type === 'new') this.create(); else if (this.pulled === f) this.openPane(f); else this.pull(f); }
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Home') this.go(0);
    else if (e.key === 'End') this.go(n - 1);
    else if (e.key === '/') { e.preventDefault(); this.openSearch(true); return; }
    else if (e.key === ' ') { if (e.repeat) { e.preventDefault(); return; } if (this.player?.state.playing) this.player.pause(); else if (this.panes[f]?.room?.finished) this.playDraft(this.panes[f].room); }
    else return;
    e.preventDefault();
  }

  // ---- Doing ----

  // Opens a song: its pane grows from where it stands to fill the window, in the song's colour,
  // and the room appears through it.
  openPane(i) {
    const p = this.panes[i];
    if (!p) return;
    if (p.type === 'new') return this.create();
    // An album opens into its page, as a song opens into its room; on the page, it leads back.
    if (p.type === 'album') { this.pull(null, false); return this.setFocus(p.focus ? null : p.album.id); }
    if (p.type === 'collection') { this.pull(null, false); return this.fold(p.collection.id); }
    const room = this.use('room');
    if (!room) return this.toast('The room view is switched off.');
    this.storage.set('front', p.room.id);
    const node = this.parts[i];
    const r = node.getBoundingClientRect();
    const W = window.innerWidth; const H = window.innerHeight;
    const veil = el('div', { class: 'hm-morph', style: p.room.color ? `--tint:${p.room.color}` : null, 'aria-hidden': 'true' });
    document.body.append(veil);
    this.root.classList.add('leaving');
    const from = `translate(${r.left}px, ${r.top}px) scale(${r.width / W}, ${r.height / H})`;
    const grow = veil.animate([{ transform: from, opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.22, .8, .24, 1)', fill: 'forwards' });
    grow.finished.then(() => {
      room.open(p.room.id);
      requestAnimationFrame(() => {
        veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' }).finished.then(() => veil.remove());
      });
    });
  }

  playDraft(room) {
    const f = room.finished;
    if (!f || !this.player) return;
    const key = `finished:${room.id}`;
    const s = this.player.state;
    if (s.key === key && s.playing) this.player.pause();
    else this.player.playMedia(f.media, s.key === key ? s.t : 0, key);
  }

  ticks() {
    const s = this.player?.state;
    for (const node of this.parts || []) {
      if (!node.play || node.play.disabled) continue;
      const on = !!s?.playing && s.key === `finished:${node.dataset.room}`;
      node.play.classList.toggle('on', on);
      node.play.setAttribute('aria-label', on ? 'Pause the draft' : 'Play the draft');
    }
  }

  lookSettings() {
    const dens = Number(this.storage.get('density', 0.5));
    const out = el('output', { class: 'hm-dens-v' }, densityName(dens));
    const density = el('label', { class: 'hm-dens' }, el('span', {}, el('b', {}, 'Pane density'), el('small', {}, 'How close the songs stand on Home.')),
      el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: dens, 'aria-label': 'Pane density',
        oninput: (e) => { const v = Number(e.target.value); this.storage.set('density', v); out.textContent = densityName(v); this.kick(); } }),
      out);
    const dof = el('label', { class: 'hm-dens hm-dof' }, el('span', {}, el('b', {}, 'Depth of field'), el('small', {}, 'Songs further back soften, so the one in front reads clearly.')),
      el('input', { type: 'checkbox', checked: this.storage.get('dof', true) !== false, 'aria-label': 'Depth of field',
        onchange: (e) => { this.storage.set('dof', e.target.checked); this.kick(); } }));
    return el('div', { class: 'hm-look' }, density, dof);
  }

  // Quick capture into Unsorted, without leaving Home.
  async capture(kind) {
    const id = this.m.UNSORTED;
    const spot = { x: 120 + Math.round(Math.random() * 500), y: 100 + Math.round(Math.random() * 300) };
    if (kind === 'memo') {
      const rec = this.use('recorder');
      if (!rec) return this.toast('Recording is switched off.');
      const take = await rec.record();
      if (!take) return;
      await this.m.addItem(id, { kind: 'memo', seconds: take.seconds, ...spot }, take.blob);
      this.toast('Kept in Unsorted.');
      return;
    }
    const d = ui.dialog({ title: 'Jot it down', size: 'box', className: 'hm-jot', onClose: () => d.element.remove() });
    const ta = el('textarea', { class: 'field', rows: '5', placeholder: 'A line, a title, an idea…' });
    const keep = async () => { const text = ta.value.trim(); d.close(); if (text) { await this.m.addItem(id, { kind: 'words', text, ...spot }); this.toast('Kept in Unsorted.'); } };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) keep(); });
    d.setContent(ta, el('div', { class: 'row hm-jot-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: keep }, 'Keep')));
    d.open();
    setTimeout(() => ta.focus(), 30);
  }

  // The version mark opens this: what changed in each version.
  whatsNew() {
    const { version, build } = this.app.config;
    const d = ui.dialog({ title: 'What\'s new', size: 'box', className: 'hm-news', onClose: () => d.element.remove() });
    d.setContent(
      el('p', { class: 'hm-news-now' }, `You have version ${version}${build ? ` (build ${build})` : ''}.`),
      ...CHANGES.map((c) => el('section', { class: `hm-news-v${c.v === version ? ' now' : ''}` },
        el('h3', {}, el('b', {}, `v${c.v}`), el('small', {}, c.date)),
        el('ul', {}, c.notes.map((n) => el('li', {}, n))))));
    d.open();
  }

  create() {
    const methods = this.m.methods();
    let chosen = methods[0]?.id || 'seed-to-song';
    const d = ui.dialog({ title: 'Add a song', size: 'box', className: 'hm-newsong', onClose: () => d.element.remove() });
    const name = el('input', { type: 'text', class: 'field', id: 'new-song-title', placeholder: 'Working title', maxlength: '120' });
    const cards = methods.map((m) => el('button', { type: 'button', class: `method-card${m.id === chosen ? ' on' : ''}`, 'aria-pressed': String(m.id === chosen),
      onclick: (e) => { chosen = m.id; cards.forEach((c) => { c.classList.toggle('on', c === e.currentTarget); c.setAttribute('aria-pressed', String(c === e.currentTarget)); }); } },
      el('b', {}, m.name), el('span', {}, m.about)));
    const go = () => {
      const room = this.m.createRoom({ title: name.value.trim() || 'Untitled song', method: chosen });
      d.close();
      this.storage.set('front', room.id);
      this.use('room')?.open(room.id);
    };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    d.setContent(
      el('label', { class: 'label', for: 'new-song-title' }, 'Title'), name,
      methods.length > 1 ? [el('p', { class: 'label' }, 'Method'), el('div', { class: 'method-list' }, cards)] : null,
      el('div', { class: 'row hm-new-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: go }, 'Open the room')));
    d.open();
    setTimeout(() => name.focus(), 30);
  }
}

// A cover picture, made square-ish and small enough to share with every song in the album.
async function coverImage(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const side = 900;
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 600_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const png = file.type === 'image/png';
    return (await new Promise((r) => canvas.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.88))) || file;
  } catch { return file; }
}
