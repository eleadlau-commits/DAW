// Organising Home with one gesture: press and hold. (The rules are in hold.js.)
//
// - Holding a pane lifts it; a tray of places to drop it rises from the bottom (showTray).
// - Holding and letting go, or a right-click, opens the pane's own menu (paneMenu).
// - The Library is a sheet that slides up from the bottom: the folder tree, where a row is held
//   and dragged onto an album or collection, and Select ticks several songs at once (library).
// One sheet serves the menu and the Library: on a phone it rises from the bottom; on a wide screen
// a menu opens where it was asked for.

import { ui } from 'folio';
import { units } from './albums.js';
import { dropTargets, canDrop, picked, SLOP } from './hold.js';
import { icon } from './icons.js';

const { el } = ui;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const wide = () => window.innerWidth > 680;

// ---- The sheet ----

export function closeSheet(home) { home.sheet?.close(); }

export function sheet(home, { title, sub = null, body, cls = '', at = null, actions = null, onClose = null }) {
  closeSheet(home);
  const scrim = el('div', { class: 'hm-scrim' });
  const box = el('div', { class: `hm-sheet ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const holder = el('div', { class: 'hm-sh-body' }, body);
  const titleEl = el('b', { class: 'hm-sh-title' }, title);
  const subEl = el('span', { class: 'hm-sh-sub' }, sub || '');
  const head = el('div', { class: 'hm-sh-head' }, el('div', { class: 'hm-sh-grab', 'aria-hidden': 'true' }),
    el('div', { class: 'hm-sh-line' }, titleEl, subEl, el('span', { class: 'hm-sh-acts' }, actions),
      el('button', { type: 'button', class: 'hm-sh-x', 'aria-label': 'Close', title: 'Close (Esc)', onclick: () => close() }, icon('close'))));
  box.append(head, holder);
  let closed = false;
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', esc, true);
    if (home.sheet?.box === box) home.sheet = null;
    box.classList.add('out'); scrim.classList.add('out');
    setTimeout(() => { box.remove(); scrim.remove(); }, 220);
    onClose?.();
  };
  scrim.addEventListener('pointerdown', (e) => { e.preventDefault(); close(); });
  document.addEventListener('keydown', esc, true);
  // Pulled down by its head, the sheet goes away.
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || wide()) return;
    const y0 = e.clientY;
    head.setPointerCapture(e.pointerId);
    const mv = (ev) => { box.style.transform = `translateY(${Math.max(0, ev.clientY - y0)}px)`; };
    const up = (ev) => {
      head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
      if (ev.clientY - y0 > 80) close(); else box.style.transform = '';
    };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
  });
  document.body.append(scrim, box);
  if (at && wide()) {
    box.classList.add('at');
    const r = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(at.x, innerWidth - r.width - 8))}px`;
    box.style.top = `${Math.max(8, Math.min(at.y, innerHeight - r.height - 8))}px`;
  }
  const api = {
    box, close,
    setBody: (b) => { holder.replaceChildren(b); holder.scrollTop = 0; },
    setHead: (t, s = '') => { titleEl.textContent = t; subEl.textContent = s; },
  };
  home.sheet = api;
  if (!window.matchMedia('(pointer: coarse)').matches) setTimeout(() => box.querySelector('.hm-sh-row')?.focus({ preventScroll: true }), 30);
  return api;
}

// A row in a sheet: a label, maybe something on the right, maybe a chevron.
function row(label, { onclick, right = null, chev = false, danger = false, on = null, cls = '' } = {}) {
  return el('button', { type: 'button', class: `hm-sh-row${danger ? ' danger' : ''}${cls ? ` ${cls}` : ''}`, onclick },
    on == null ? null : el('i', { class: `hm-sh-tick${on ? ' on' : ''}` }, on ? icon('check') : null),
    el('span', { class: 'l' }, label),
    right != null || chev ? el('span', { class: 'r' }, right, chev ? icon('chev') : null) : null);
}
const back = (fn) => el('button', { type: 'button', class: 'hm-sh-row hm-sh-back', onclick: fn }, icon('back'), el('span', { class: 'l' }, 'Back'));
const list = (...rows) => el('div', { class: 'hm-sh-list' }, rows.flat().filter(Boolean));

const newestFirst = (home) => home.albums().slice().sort((a, b) => (b.newest || 0) - (a.newest || 0));

// ---- The pane's menu: hold and let go, or right-click ----

export function paneMenu(home, i, at = null) {
  const p = home.panes?.[i];
  if (!p || p.type === 'new' || p.type === 'unsorted') return;
  const key = home.key_(p);
  const index = () => home.panes.findIndex((q) => home.key_(q) === key);
  let s;
  const done = (fn) => () => { s.close(); fn(); };

  if (p.type === 'song') {
    const room = p.room;
    const albumPick = () => list(back(() => s.setBody(main())),
      row('No album', { on: !room.album, onclick: done(() => home.putInAlbum(room, null)) }),
      newestFirst(home).map((a) => row(a.title, { on: room.album?.id === a.id, onclick: done(() => { home.putInAlbum(room, a); home.toast(`"${room.title}" is in ${a.title}.`); }) })),
      row('New album…', { onclick: done(() => home.newAlbum(room)) }));
    const tints = () => el('span', { class: 'hm-sh-tints' }, [null, ...(home.m.ROOM_TINTS || [])].map((c) => {
      const b = el('i', { class: `hm-sh-tint${(room.color || null) === c ? ' on' : ''}${c ? '' : ' none'}`, style: c ? `--c:${c}` : null, role: 'button', tabindex: '0',
        'aria-label': c ? `Colour ${c}` : 'Clear glass',
        onclick: (e) => { e.stopPropagation(); home.m.updateRoom(room.id, { color: c }); room.color = c; s.setBody(main()); } });
      return b;
    }));
    const main = () => list(
      row('Open the song', { chev: true, onclick: done(() => home.openPane(index())) }),
      row('Rename', { onclick: done(() => home.ask('Rename the song', 'Song name', '', 'Rename', (v) => { if (v) home.m.renameRoom(room.id, v); }, room.title)) }),
      row('Album', { right: room.album?.title || 'None', chev: true, onclick: () => s.setBody(albumPick()) }),
      el('div', { class: 'hm-sh-row static' }, el('span', { class: 'l' }, 'Colour'), el('span', { class: 'r' }, tints())),
      row('Share', { chev: true, onclick: done(() => home.shareMany([room], room.title)) }),
      row('Save as a file', { onclick: done(() => home.saveFile([room], room.title, 'song')) }),
      row('Delete…', { danger: true, onclick: done(() => home.confirmDelete(room)) }));
    s = sheet(home, { title: room.title, sub: p.album ? `in ${p.album.title}` : '', body: main(), cls: 'hm-menu', at });
    return;
  }

  if (p.type === 'album') {
    const a = p.album;
    const colPick = () => list(back(() => s.setBody(main())),
      row('No collection', { on: !p.collection, onclick: done(() => home.putInCollection(a, null)) }),
      home.collections().map((c) => row(c.title, { on: p.collection?.id === c.id, onclick: done(() => home.putInCollection(a, c)) })),
      row('New collection…', { onclick: done(() => home.newCollection(a)) }));
    const main = () => list(
      row(p.folded ? 'Open the album' : 'Fold into one plate', { onclick: done(() => home.fold(a.id)) }),
      row('Rename', { onclick: done(() => home.ask('Rename the album', 'Album name', '', 'Rename', (v) => { if (v) home.setAlbum(a.id, { title: v }); }, a.title)) }),
      row('Collection', { right: p.collection?.title || 'None', chev: true, onclick: () => s.setBody(colPick()) }),
      row(a.cover ? 'Change the cover…' : 'Choose a cover…', { onclick: done(() => home.chooseCover(a)) }),
      row('Share the album', { chev: true, onclick: done(() => home.shareAlbum(a)) }),
      row('Save as a file', { onclick: done(() => home.saveFile(a.songs, a.title, 'album')) }),
      row('Unmake the album', { danger: true, onclick: done(() => home.removeAlbum(a)) }));
    s = sheet(home, { title: a.title, sub: `Album · ${plural(a.songs.length, 'song')}`, body: main(), cls: 'hm-menu', at });
    return;
  }

  if (p.type === 'collection') {
    const c = p.collection;
    const songs = c.albums.flatMap((a) => a.songs);
    s = sheet(home, { title: c.title, sub: `Collection · ${plural(c.albums.length, 'album')}`, cls: 'hm-menu', at, body: list(
      row(p.folded ? 'Open the collection' : 'Fold into one block', { onclick: done(() => home.fold(c.id)) }),
      row('Rename', { onclick: done(() => home.ask('Rename the collection', 'Collection name', '', 'Rename', (v) => { if (v) home.setCollection(c.id, { title: v }); }, c.title)) }),
      row('Share the collection', { chev: true, onclick: done(() => home.shareMany(songs, c.title)) }),
      row('Save as a file', { onclick: done(() => home.saveFile(songs, c.title, 'collection')) }),
      row('Unmake the collection', { danger: true, onclick: done(() => home.removeCollection(c)) })) });
  }
}

// ---- The tray: where a lifted pane can be dropped ----

export function showTray(home, p) {
  hideTray(home);
  const targets = dropTargets(p, { albums: newestFirst(home), collections: home.collections() });
  const tile = (t, k) => {
    const chip = t.kind === 'album' || t.kind === 'collection' ? el('i', { class: `hm-drop-chip k-${t.kind}` }) : null;
    if (t.kind === 'album' && t.unit.cover) home.m.mediaUrl(t.unit.cover).then((u) => { if (u && chip) chip.style.backgroundImage = `url("${u}")`; });
    const ic = { 'new-album': 'plus', 'new-collection': 'plus', 'out-album': 'out', 'out-collection': 'out', delete: 'trash' }[t.kind];
    return el('div', { class: `hm-drop k-${t.kind}`, 'data-k': String(k) }, chip || icon(ic), el('span', {}, t.label));
  };
  const tray = el('div', { class: 'hm-tray', 'aria-hidden': 'true' },
    el('p', { class: 'hm-tray-hint' }, targets.length ? 'Slide along the row to move it, or drop it here' : 'Slide along the row to move it'),
    targets.length ? el('div', { class: 'hm-tray-row' }, targets.map(tile)) : null);
  tray.targets = targets;
  tray.pane = p;
  home.root.append(tray);
  requestAnimationFrame(() => tray.classList.add('in'));
  home.tray = tray;
}

export function hideTray(home) {
  const t = home.tray;
  if (!t) return;
  home.tray = null;
  t.classList.remove('in');
  setTimeout(() => t.remove(), 240);
}

// The drop place under the finger, lit; or null.
export function trayHit(home, x, y) {
  const t = home.tray;
  if (!t) return null;
  const node = document.elementFromPoint(x, y)?.closest?.('.hm-drop');
  for (const d of t.querySelectorAll('.hm-drop')) d.classList.toggle('hot', d === node);
  if (!node || !t.contains(node)) return null;
  const target = t.targets[Number(node.dataset.k)];
  return target ? { target, pane: t.pane } : null;
}

export function dropOn(home, { target: t, pane: p }) {
  const room = p.room;
  if (t.kind === 'album') { home.putInAlbum(room, t.unit); home.toast(`"${room.title}" is in ${t.unit.title}.`); }
  else if (t.kind === 'new-album') home.newAlbum(room);
  else if (t.kind === 'out-album') { home.putInAlbum(room, null); home.toast(`"${room.title}" is out of ${p.album?.title || 'its album'}.`); }
  else if (t.kind === 'delete') home.confirmDelete(room);
  else if (t.kind === 'collection') { home.putInCollection(p.album, t.unit); home.toast(`"${p.album.title}" is in ${t.unit.title}.`); }
  else if (t.kind === 'new-collection') home.newCollection(p.album);
  else if (t.kind === 'out-collection') { home.putInCollection(p.album, null); home.toast(`"${p.album.title}" is out of ${p.collection?.title || 'its collection'}.`); }
}

// ---- The Library ----

export function library(home) {
  const m = home.m;
  const shut = new Set(home.storage.get('libShut', []));
  let selecting = false;
  const sel = new Set(); // song ids
  const selAlbums = new Map(); // album id → its song ids
  let drag = null; // { what, row, ghost, over, ok }
  let swallow = false; // the click that ends a drag does nothing else

  const selectBtn = el('button', { type: 'button', class: 'hm-sh-txt', onclick: () => { selecting = !selecting; sel.clear(); selAlbums.clear(); draw(); } }, 'Select');
  const tree = el('div', { class: 'lb-tree', role: 'tree' });
  const bar = el('div', { class: 'lb-bar' });
  const foot = el('div', { class: 'lb-foot' });
  const body = el('div', { class: 'lb-body' }, tree, foot, bar);
  const s = sheet(home, { title: 'Library', body, cls: 'hm-lib', actions: selectBtn });

  const go = (key, pull) => { s.close(); home.reveal(key, { pull }); };
  const toggle = (id) => { if (shut.has(id)) shut.delete(id); else shut.add(id); home.storage.set('libShut', [...shut]); draw(); };
  const twist = (id) => el('button', { type: 'button', class: `lb-twist${shut.has(id) ? '' : ' open'}`, 'aria-label': shut.has(id) ? 'Open' : 'Close', onclick: (e) => { e.stopPropagation(); toggle(id); } });
  const tick = (on) => (selecting ? el('i', { class: `lb-tick${on ? ' on' : ''}` }, on ? icon('check') : null) : null);

  const songRow = (r, depth, album = null) => {
    const n = el('div', { class: 'lb-row lb-song', style: `--d:${depth}`, role: 'treeitem', onclick: () => {
      if (swallow) return;
      if (selecting) { if (sel.has(r.id)) sel.delete(r.id); else sel.add(r.id); draw(); } else go(r.id, true);
    } }, tick(sel.has(r.id)), el('i', { class: 'lb-chip' }), el('span', {}, r.title), r.finished ? el('small', {}, 'draft') : null);
    n.what = { kind: 'song', id: r.id, album: album?.id || null, room: r };
    n.onto = { kind: 'song', album: album?.id || null, unit: album };
    return n;
  };
  const albumRows = (a, depth, collection = null) => {
    const chip = el('i', { class: 'lb-chip' });
    if (a.cover) m.mediaUrl(a.cover).then((u) => { if (u) chip.style.backgroundImage = `url("${u}")`; });
    const n = el('div', { class: 'lb-row lb-album', style: `--d:${depth}`, role: 'treeitem', onclick: () => {
      if (swallow) return;
      if (selecting) { if (selAlbums.has(a.id)) selAlbums.delete(a.id); else selAlbums.set(a.id, a.songs.map((r) => r.id)); draw(); } else go(`album:${a.id}`);
    } }, twist(a.id), tick(selAlbums.has(a.id)), chip, el('span', {}, a.title), el('small', {}, `${a.songs.length}`));
    n.what = { kind: 'album', id: a.id, collection: collection?.id || null, unit: a };
    n.onto = { kind: 'album', id: a.id, unit: a };
    return [n, ...(shut.has(a.id) ? [] : a.songs.map((r) => songRow(r, depth + 1, a)))];
  };

  const draw = () => {
    const all = units(home.songOrder());
    const rows = [];
    for (const u of all) {
      if (u.kind === 'song') rows.push(songRow(u.room, 0));
      else if (u.kind === 'album') rows.push(...albumRows(u, 0));
      else {
        const n = el('div', { class: 'lb-row lb-collection', style: '--d:0', role: 'treeitem', onclick: () => { if (!swallow && !selecting) go(`collection:${u.id}`); } },
          twist(u.id), el('i', { class: 'lb-chip' }), el('span', {}, u.title), el('small', {}, plural(u.albums.length, 'album')));
        n.onto = { kind: 'collection', id: u.id, unit: u };
        rows.push(n);
        if (!shut.has(u.id)) for (const a of u.albums) rows.push(...albumRows(a, 1, u));
      }
    }
    const loose = m.items(m.unsorted()?.id).length;
    const root = el('div', { class: 'lb-root' }, 'Drop here to take it out');
    root.onto = { kind: 'root' };
    tree.replaceChildren(...[
      selecting ? null : el('div', { class: 'lb-row lb-unsorted', style: '--d:0', onclick: () => go(m.unsorted()?.id) }, el('i', { class: 'lb-chip' }), el('span', {}, 'Unsorted'), el('small', {}, `${loose}`)),
      ...(rows.length ? rows : [el('p', { class: 'hint' }, 'No songs yet.')]),
      root].filter(Boolean));
    selectBtn.textContent = selecting ? 'Done' : 'Select';
    s.box.classList.toggle('selecting', selecting);
    const everything = all.flatMap((u) => (u.kind === 'song' ? [u.room] : u.kind === 'album' ? u.songs : u.albums.flatMap((a) => a.songs)));
    foot.replaceChildren(...[selecting ? el('small', { class: 'lb-tip' }, 'Tick songs or whole albums.') : el('small', { class: 'lb-tip' }, window.matchMedia('(pointer: coarse)').matches ? 'Hold a song and drag it onto an album.' : 'Drag a song onto an album, or an album onto a collection.'),
      selecting ? null : el('button', { type: 'button', class: 'hm-sh-txt', onclick: () => { s.close(); home.saveFile(everything, 'Ripple library', 'library'); } }, 'Save everything as a file')].filter(Boolean));
    drawBar();
  };

  const chosen = () => picked(home.songOrder().map((r) => r.id), [...sel], selAlbums).map((id) => m.room(id)).filter(Boolean);
  const drawBar = () => {
    const rooms = selecting ? chosen() : [];
    bar.classList.toggle('in', rooms.length > 0);
    if (!rooms.length) { bar.replaceChildren(); return; }
    const b = (label, fn, cls = '') => el('button', { type: 'button', class: cls, onclick: fn }, label);
    bar.replaceChildren(el('b', {}, plural(rooms.length, 'song')),
      b('Put in album', () => pickAlbum(rooms)),
      b('Share', () => { s.close(); home.shareMany(rooms, plural(rooms.length, 'song')); }),
      b('Save', () => { s.close(); home.saveFile(rooms, plural(rooms.length, 'song'), 'library'); }),
      b('Delete', () => home.confirmDeleteMany(rooms, () => { sel.clear(); selAlbums.clear(); draw(); }), 'd'));
  };
  const pickAlbum = (rooms) => {
    const put = (a) => { for (const r of rooms) home.putInAlbum(r, a); home.toast(a ? `${plural(rooms.length, 'song')} put in ${a.title}.` : `${plural(rooms.length, 'song')} taken out of their albums.`); selecting = false; sel.clear(); selAlbums.clear(); s.setHead('Library'); s.setBody(body); draw(); };
    s.setHead('Put in album', plural(rooms.length, 'song'));
    s.setBody(list(back(() => { s.setHead('Library'); s.setBody(body); draw(); }),
      row('No album', { onclick: () => put(null) }),
      newestFirst(home).map((a) => row(a.title, { right: plural(a.songs.length, 'song'), onclick: () => put(a) })),
      row('New album…', { onclick: () => home.ask('New album', 'Album name', `${plural(rooms.length, 'song')} go in.`, 'Make the album', (v) => {
        put({ id: `al${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: v || 'Untitled album' });
      }) })));
  };

  // Dragging a row: a mouse drags at once; a finger holds a moment first, so the list still scrolls.
  const target = (x, y) => document.elementFromPoint(x, y)?.closest?.('.lb-row, .lb-root');
  const light = (n) => { for (const r of tree.querySelectorAll('.drop')) if (r !== n) r.classList.remove('drop'); n?.classList.add('drop'); };
  let scroller = null;
  const autoscroll = (y) => {
    const r = tree.getBoundingClientRect();
    const v = y < r.top + 40 ? -8 : y > r.bottom - 40 ? 8 : 0;
    clearInterval(scroller); scroller = null;
    if (v) scroller = setInterval(() => { tree.scrollTop += v; }, 16);
  };
  const end = () => {
    clearInterval(scroller); scroller = null;
    if (!drag) return;
    drag.ghost?.remove(); drag.row.classList.remove('lifted'); tree.classList.remove('dragging'); light(null);
    drag = null;
  };
  tree.addEventListener('pointerdown', (e) => {
    const n = e.target.closest('.lb-row');
    if (!n?.what || selecting || e.button !== 0 || e.target.closest('.lb-twist')) return;
    const touch = e.pointerType !== 'mouse';
    const x0 = e.clientX; const y0 = e.clientY;
    let live = false; let last = e;
    const begin = () => {
      live = true;
      const r = n.getBoundingClientRect();
      const ghost = n.cloneNode(true);
      ghost.className = 'lb-row lb-ghost';
      Object.assign(ghost.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
      document.body.append(ghost);
      drag = { what: n.what, row: n, ghost, dx: x0 - r.left, dy: y0 - r.top, hit: null };
      n.classList.add('lifted'); tree.classList.add('dragging');
      navigator.vibrate?.(10);
      move(last);
    };
    const timer = touch ? setTimeout(begin, 350) : null;
    const move = (ev) => {
      last = ev;
      if (!live) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) <= SLOP) return;
        if (touch) { stop(); return; } // a finger that moves before the hold is scrolling
        begin();
      }
      drag.ghost.style.left = `${ev.clientX - drag.dx}px`;
      drag.ghost.style.top = `${ev.clientY - drag.dy}px`;
      const over = target(ev.clientX, ev.clientY);
      const ok = over?.onto && canDrop(drag.what, over.onto);
      drag.hit = ok ? over : null;
      light(drag.hit);
      autoscroll(ev.clientY);
    };
    const stop = () => {
      clearTimeout(timer);
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', cancel);
    };
    const up = () => {
      stop();
      if (!live) return;
      const hit = drag?.hit; const what = drag?.what;
      end();
      swallow = true; setTimeout(() => { swallow = false; }, 0);
      if (!hit) return;
      apply(what, hit.onto);
      setTimeout(draw, 60);
    };
    const cancel = () => { stop(); end(); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', cancel);
  });
  // While a row is held, the finger drags it and the list stays still.
  tree.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  tree.addEventListener('contextmenu', (e) => e.preventDefault());

  const apply = (what, onto) => {
    if (what.kind === 'song') {
      const album = onto.kind === 'root' ? null : onto.unit;
      home.putInAlbum(what.room, album);
      home.toast(album ? `"${what.room.title}" is in ${album.title}.` : `"${what.room.title}" is out of its album.`);
    } else if (what.kind === 'album') {
      const c = onto.kind === 'root' ? null : onto.unit;
      home.putInCollection(what.unit, c);
      home.toast(c ? `"${what.unit.title}" is in ${c.title}.` : `"${what.unit.title}" is out of its collection.`);
    }
  };

  draw();
  return s;
}

