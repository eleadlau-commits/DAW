// Material: the core of Ripple. It keeps the world (rooms, their items, lineage, anchors, takes,
// lyric versions, comments in layers) and the files of recordings and pictures, and offers them
// to every other feature as the `material` service. Every change can be undone, per room.
//
// Saved data: 'world' → { format: 2, rooms, items, links, comments } (model.js; format 1 is
// converted on load). Files: IndexedDB (media.js); a file nothing uses any more is cleared on the
// next start, so undo can always bring a deleted recording back during a session.

import { Feature } from 'folio';
import * as M from './model.js';
import { Media } from './media.js';

const UNDO_DEPTH = 80;

export default class Material extends Feature {
  start() {
    this.world = M.mend(this.storage.get('world', null));
    this.files = new Media();
    this.undo = new Map(); // roomId → { past: [json], future: [json], last: json }
    if (!M.roomOf(this.world, M.UNSORTED)) M.makeRoom(this.world, { kind: M.UNSORTED, id: M.UNSORTED, title: 'Unsorted' });
    this.storage.set('world', this.world);
    // Each room's state as it opens, so the very first change can be undone too.
    for (const r of this.world.rooms) this.undo.set(r.id, { past: [], future: [], last: JSON.stringify(this.snap(r.id)) });
    this.on('app:ready', () => this.sweep());

    this.defineSlot('methods', 'A songwriting method, as data: { id, name, about, markers: [section names a new song starts with], suggest: [more section names], kinds, prompts: { kind: text }, stages, stageOf?(progress), order }.');

    const self = this;
    const W = () => this.world;
    const commit = (roomId, result) => { this.save(roomId); return result; };
    this.provide('material', {
      M,
      KINDS: M.KINDS,
      UNSORTED: M.UNSORTED,
      TAG_COLORS: M.TAG_COLORS,
      ROOM_TINTS: M.ROOM_TINTS,
      headline: M.headline,
      seconds: M.seconds,
      get world() { return self.world; },

      // Reading
      rooms: () => W().rooms.filter((r) => r.kind !== M.UNSORTED).sort((a, b) => b.updated - a.updated),
      unsorted: () => M.roomOf(W(), M.UNSORTED),
      room: (id) => M.roomOf(W(), id),
      items: (roomId) => M.itemsIn(W(), roomId),
      item: (id) => M.itemOf(W(), id),
      links: (roomId) => M.linksIn(W(), roomId),
      comments: (roomId) => M.commentsIn(W(), roomId),
      commentsOn: (roomId, target) => M.commentsOn(W(), roomId, target),
      parents: (id) => M.parentsOf(W(), id).map((x) => M.itemOf(W(), x)).filter(Boolean),
      children: (id) => M.childrenOf(W(), id).map((x) => M.itemOf(W(), x)).filter(Boolean),
      fates: (roomId) => M.fates(W(), roomId),
      progress: (roomId) => M.progress(W(), roomId),
      length: (roomId) => M.songLength(W(), roomId),
      anchorTime: (item) => M.anchorTime(W(), item),
      activeTake: M.activeTake,
      sectionAt: M.sectionAt,

      methods: () => this.slot('methods').items.slice().sort((a, b) => (a.order ?? 50) - (b.order ?? 50)),
      method: (id) => this.slot('methods').items.find((m) => m.id === id) || this.slot('methods').items[0] || null,

      // Rooms
      createRoom: ({ title, method }) => {
        const m = this.use('material').method(method);
        const room = M.makeRoom(W(), { title, method: m?.id || method, markers: m?.markers });
        return commit(room.id, room);
      },
      updateRoom: (id, changes) => commit(id, M.updateRoom(W(), id, changes)),
      renameRoom: (id, title) => commit(id, M.updateRoom(W(), id, { title })),
      removeRoom: (id) => { if (id === M.UNSORTED) return; M.removeRoom(W(), id); this.undo.delete(id); this.save(id); },
      setFinished: async (roomId, blob, { name, seconds } = {}) => {
        if (!blob) return commit(roomId, M.updateRoom(W(), roomId, { finished: null }));
        const media = M.newId('m');
        await this.keep(media, blob);
        return commit(roomId, M.updateRoom(W(), roomId, { finished: { media, mime: blob.type || '', seconds: seconds || 0, name: M.tidy(name, 80) || 'Finished track' } }));
      },
      useTakeAsFinished: (roomId, item) => {
        const take = M.activeTake(item);
        if (!take) return null;
        return commit(roomId, M.updateRoom(W(), roomId, { finished: { media: take.media, mime: take.mime, seconds: take.seconds, name: `${M.headline(item, 40)}, ${take.name}` } }));
      },
      addTag: (roomId, name, color) => commit(roomId, M.addTag(W(), roomId, name, color)),
      removeTag: (roomId, tagId) => commit(roomId, M.removeTag(W(), roomId, tagId)),

      // Items
      addItem: async (roomId, fields, blob = null) => {
        const extra = {};
        if (blob) {
          extra.media = M.newId('m');
          extra.mime = blob.type || '';
          await this.keep(extra.media, blob);
        }
        const item = fields.from
          ? M.grow(W(), fields.from, { ...fields, from: undefined, ...extra })
          : M.makeItem(W(), roomId, { ...fields, ...extra });
        return commit(item.room, item);
      },
      updateItem: (id, changes, { quiet = false } = {}) => {
        const item = M.updateItem(W(), id, changes);
        if (item) this.save(item.room, { quiet });
        return item;
      },
      removeItem: (id, places = {}) => {
        const item = M.itemOf(W(), id);
        if (!item) return;
        M.removeItem(W(), id, places);
        this.save(item.room);
      },
      moveToRoom: (id, roomId) => {
        const item = M.itemOf(W(), id);
        const from = item?.room;
        const moved = M.moveToRoom(W(), id, roomId);
        if (moved) { this.save(from); this.save(roomId); }
        return moved;
      },
      bin: (id, binned = true) => {
        const item = M.itemOf(W(), id);
        if (!item) return null;
        if (binned) { item.binned = true; } else delete item.binned;
        item.updated = Date.now();
        return commit(item.room, item);
      },
      link: (fromId, toId) => { const a = M.itemOf(W(), fromId); const row = a ? M.link(W(), a.room, fromId, toId) : null; if (row) this.save(a.room); return row; },

      // Takes
      addTake: async (itemId, blob, { seconds, name } = {}) => {
        const item = M.itemOf(W(), itemId);
        if (!item || !blob) return null;
        const media = M.newId('m');
        await this.keep(media, blob);
        const take = M.addTake(W(), item, { media, mime: blob.type, seconds, name });
        return commit(item.room, take);
      },
      chooseTake: (itemId, takeId) => { const item = M.itemOf(W(), itemId); const t = M.chooseTake(item, takeId); if (t) { item.updated = Date.now(); this.save(item.room); } return t; },
      renameTake: (itemId, takeId, name) => { const item = M.itemOf(W(), itemId); const t = item?.takes?.find((x) => x.id === takeId); if (t) { t.name = M.tidy(name, 60) || t.name; this.save(item.room); } return t; },
      removeTake: (itemId, takeId) => { const item = M.itemOf(W(), itemId); if (item && M.removeTake(W(), item, takeId)) this.save(item.room); },

      // Versions
      addVersion: (itemId, text) => { const item = M.itemOf(W(), itemId); const v = M.addVersion(W(), item, text); if (v) this.save(item.room); return v; },
      chooseVersion: (itemId, vId) => { const item = M.itemOf(W(), itemId); const v = M.chooseVersion(item, vId); if (v) { item.updated = Date.now(); this.save(item.room); } return v; },
      setVersionText: (itemId, vId, text, { quiet = false } = {}) => { const item = M.itemOf(W(), itemId); const v = M.setVersionText(item, vId, text); if (v) { item.updated = Date.now(); this.save(item.room, { quiet }); } return v; },
      removeVersion: (itemId, vId) => { const item = M.itemOf(W(), itemId); if (item && M.removeVersion(W(), item, vId)) this.save(item.room); },

      // Anchors and markers
      shiftAfter: (roomId, from, by, opts) => { const n = M.shiftAfter(W(), roomId, from, by, opts); if (n) this.save(roomId); return n; },
      snapToSections: (roomId, ids, reach) => { const n = M.snapToSections(W(), roomId, ids, reach); if (n) this.save(roomId); return n; },
      setAnchor: (itemId, anchor) => { const item = M.setAnchor(W(), itemId, anchor); if (item) this.save(item.room); return item; },
      addMarker: (roomId, t, name) => commit(roomId, M.addMarker(W(), roomId, t, name)),
      updateMarker: (roomId, id, changes, { quiet = false } = {}) => { const m = M.updateMarker(W(), roomId, id, changes); this.save(roomId, { quiet }); return m; },
      removeMarker: (roomId, id) => commit(roomId, M.removeMarker(W(), roomId, id)),

      // Comments
      addLayer: (roomId, name) => commit(roomId, M.addLayer(W(), roomId, name)),
      removeLayer: (roomId, id) => commit(roomId, M.removeLayer(W(), roomId, id)),
      toggleLayer: (roomId, id) => { const l = M.roomOf(W(), roomId)?.layers.find((x) => x.id === id); if (l) { l.hidden = !l.hidden || undefined; this.save(roomId); } },
      addComment: (roomId, fields) => commit(roomId, M.addComment(W(), roomId, { by: this.slot('account').items[0]?.name?.() || '', ...fields })),
      removeComment: (id) => { const c = M.removeComment(W(), id); if (c) this.save(c.room); },
      updateComment: (id, changes) => { const c = M.updateComment(W(), id, changes); if (c) this.save(c.room); return c; },
      comment: (id) => W().comments.find((c) => c.id === id) || null,
      setActiveLayer: (roomId, id) => { if (M.setActiveLayer(W(), roomId, id)) this.save(roomId); },
      renameLayer: (roomId, id, name) => commit(roomId, M.renameLayer(W(), roomId, id, name)),
      currentLayer: (roomId) => M.currentLayer(M.roomOf(W(), roomId)),
      layerColour: (roomId, id) => M.layerColour(M.roomOf(W(), roomId), id),

      // Undo, per room
      undo: (roomId) => this.step(roomId, -1),
      redo: (roomId) => this.step(roomId, 1),
      canUndo: (roomId) => !!this.undo.get(roomId)?.past.length,
      canRedo: (roomId) => !!this.undo.get(roomId)?.future.length,

      // Files
      mediaUrl: (id) => this.files.url(id),
      mediaBlob: (id) => this.files.get(id),
      putMedia: (id, blob) => this.files.put(id, blob),
      get lasting() { return self.files.lasting; },

      // A whole room at once, for room files and syncing: { room, items, links, comments }.
      snapshot: (roomId) => this.snap(roomId),
      adopt: (snap, { remote = false } = {}) => {
        this.replace(snap);
        this.save(snap.room.id, { remote });
        return M.roomOf(W(), snap.room.id);
      },
      newId: M.newId,
      save: (roomId) => this.save(roomId),
    });
  }

  snap(roomId) {
    const room = M.roomOf(this.world, roomId);
    if (!room) return null;
    return JSON.parse(JSON.stringify({ room, items: M.itemsIn(this.world, roomId), links: M.linksIn(this.world, roomId), comments: M.commentsIn(this.world, roomId) }));
  }

  replace({ room, items = [], links = [], comments = [] }) {
    const w = this.world;
    const rest = { rooms: w.rooms.filter((r) => r.id !== room.id), items: w.items.filter((i) => i.room !== room.id), links: w.links.filter((l) => l.room !== room.id), comments: w.comments.filter((c) => c.room !== room.id) };
    this.world = M.mend({ format: 2, rooms: [...rest.rooms, room], items: [...rest.items, ...items], links: [...rest.links, ...links], comments: [...rest.comments, ...comments] });
  }

  async keep(id, blob) {
    const kept = await this.files.put(id, blob);
    if (!kept) this.toast('This browser could not keep the file. It will be gone when you close the app.');
  }

  // Records the room's state before each change (as the last known state), so undo can go back.
  save(roomId = null, { quiet = false, remote = false } = {}) {
    if (roomId) {
      const now = JSON.stringify(this.snap(roomId));
      const u = this.undo.get(roomId) || { past: [], future: [], last: null };
      if (!this.stepping && u.last && u.last !== now && !remote) {
        // Typing in a box comes as many quiet saves: they fold into one undo step.
        if (!(quiet && u.quiet)) { u.past.push(u.last); if (u.past.length > UNDO_DEPTH) u.past.shift(); }
        u.future = [];
      }
      u.quiet = quiet;
      u.last = now;
      this.undo.set(roomId, u);
    }
    if (!this.storage.set('world', this.world)) this.toast('This device is full: the last change could not be saved.');
    this.emit('material:changed', { room: roomId, quiet, remote });
    if (!quiet) this.refresh();
  }

  step(roomId, dir) {
    const u = this.undo.get(roomId);
    if (!u) return false;
    const from = dir < 0 ? u.past : u.future;
    const to = dir < 0 ? u.future : u.past;
    if (!from.length) return false;
    to.push(u.last);
    const target = from.pop();
    this.stepping = true;
    try {
      const snap = JSON.parse(target);
      if (snap) this.replace(snap);
      u.last = target;
      u.quiet = false;
      this.save(roomId);
    } finally { this.stepping = false; }
    return true;
  }

  // Clears files that nothing in the world uses any more (from deletes in an earlier session).
  async sweep() {
    try {
      const keys = await this.files.keys();
      if (!keys) return;
      const used = new Set();
      for (const r of this.world.rooms) for (const m of M.mediaOf(this.world, r.id)) used.add(m);
      for (const k of keys) if (!used.has(k)) await this.files.remove(k);
    } catch { /* nothing to sweep */ }
  }
}
