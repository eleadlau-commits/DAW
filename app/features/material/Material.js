// Material: the core of Briktion. It keeps the world (rooms, their items, lineage links and
// sections) and the files of recordings and pictures, and offers them to every other feature as
// the `material` service. Methods (the shapes a room can take) arrive through the `methods` slot,
// as data.
//
// Saved data: 'world' → { rooms, items, links } (see model.js). Files: IndexedDB (media.js).

import { Feature } from 'folio';
import * as M from './model.js';
import { Media } from './media.js';

export default class Material extends Feature {
  start() {
    this.world = M.mend(this.storage.get('world', null));
    this.files = new Media();

    this.defineSlot('methods', 'A songwriting method, as data: { id, name, about, sections: [names a new room starts with], suggest: [more section names], kinds: [kinds it offers first], prompts: { kind: text }, order }.');

    const self = this;
    this.provide('material', {
      KINDS: M.KINDS,
      headline: M.headline,
      seconds: M.seconds,
      get world() { return self.world; },
      rooms: () => [...this.world.rooms].sort((a, b) => b.updated - a.updated),
      room: (id) => M.roomOf(this.world, id),
      items: (roomId) => M.itemsIn(this.world, roomId),
      item: (id) => M.itemOf(this.world, id),
      links: (roomId) => M.linksIn(this.world, roomId),
      inSection: (roomId, sectionId) => M.inSection(this.world, roomId, sectionId),
      parents: (id) => M.parentsOf(this.world, id).map((x) => M.itemOf(this.world, x)).filter(Boolean),
      children: (id) => M.childrenOf(this.world, id).map((x) => M.itemOf(this.world, x)).filter(Boolean),
      progress: (roomId) => M.progress(this.world, roomId),
      fates: (roomId) => M.fates(this.world, roomId),
      bin: (id, binned = true) => { const item = M.bin(this.world, id, binned); if (item) this.save(item.room); return item; },

      methods: () => this.slot('methods').items.slice().sort((a, b) => (a.order ?? 50) - (b.order ?? 50)),
      method: (id) => this.slot('methods').items.find((m) => m.id === id) || this.slot('methods').items[0] || null,

      createRoom: ({ title, method }) => {
        const m = this.use('material').method(method);
        const room = M.makeRoom(this.world, { title, method: m?.id || method, sections: m?.sections || ['Verse', 'Chorus'] });
        this.save(room.id);
        return room;
      },
      renameRoom: (id, title) => {
        const room = M.roomOf(this.world, id);
        if (!room) return null;
        room.title = M.tidy(title) || room.title;
        M.touch(this.world, id);
        this.save(id);
        return room;
      },
      setMethod: (id, method) => {
        const room = M.roomOf(this.world, id);
        if (!room) return null;
        room.method = method; // material outlives method: nothing else changes
        M.touch(this.world, id);
        this.save(id);
        return room;
      },
      removeRoom: (id) => {
        const media = M.removeRoom(this.world, id);
        for (const m of media) this.files.remove(m);
        this.save(id);
      },

      // Adds an item; a blob (recording or picture) is stored as a file first.
      addItem: async (roomId, fields, blob = null) => {
        const extra = {};
        if (blob) {
          extra.media = M.newId('m');
          extra.mime = blob.type || '';
          const kept = await this.files.put(extra.media, blob);
          if (!kept) this.toast('This browser could not keep the file. It will be gone when you close the app.');
        }
        const item = fields.from
          ? M.grow(this.world, fields.from, { ...fields, from: undefined, ...extra })
          : M.makeItem(this.world, roomId, { ...fields, ...extra });
        this.save(roomId);
        return item;
      },
      updateItem: (id, changes) => {
        const item = M.updateItem(this.world, id, changes);
        if (item) this.save(item.room);
        return item;
      },
      removeItem: (id) => {
        const item = M.itemOf(this.world, id);
        if (!item) return;
        const media = M.removeItem(this.world, id);
        if (media) this.files.remove(media);
        this.save(item.room);
      },
      link: (fromId, toId) => {
        const a = M.itemOf(this.world, fromId);
        const row = a ? M.link(this.world, a.room, fromId, toId, 'grew') : null;
        if (row) this.save(a.room);
        return row;
      },
      unlink: (fromId, toId) => {
        const before = this.world.links.length;
        this.world.links = this.world.links.filter((l) => !(l.from === fromId && l.to === toId));
        const a = M.itemOf(this.world, fromId);
        if (a && before !== this.world.links.length) this.save(a.room);
      },
      place: (itemId, sectionId, index) => {
        const item = M.place(this.world, itemId, sectionId, index);
        if (item) this.save(item.room);
        return item;
      },
      addSection: (roomId, name, at) => { const s = M.addSection(this.world, roomId, name, at); this.save(roomId); return s; },
      renameSection: (roomId, id, name) => { M.renameSection(this.world, roomId, id, name); this.save(roomId); },
      moveSection: (roomId, id, by) => { const ok = M.moveSection(this.world, roomId, id, by); if (ok) this.save(roomId); return ok; },
      removeSection: (roomId, id) => { M.removeSection(this.world, roomId, id); this.save(roomId); },

      // Files
      mediaUrl: (id) => this.files.url(id),
      mediaBlob: (id) => this.files.get(id),
      putMedia: (id, blob) => this.files.put(id, blob),
      get lasting() { return self.files.lasting; },

      // A whole room at once, for room files and syncing: { room, items, links }.
      snapshot: (roomId) => {
        const room = M.roomOf(this.world, roomId);
        if (!room) return null;
        return JSON.parse(JSON.stringify({ room, items: M.itemsIn(this.world, roomId), links: M.linksIn(this.world, roomId) }));
      },
      // Puts a room in, replacing any room with the same id.
      adopt: ({ room, items = [], links = [] }) => {
        M.removeRoom(this.world, room.id);
        const merged = M.mend({ rooms: [...this.world.rooms, room], items: [...this.world.items, ...items], links: [...this.world.links, ...links] });
        this.world = merged;
        this.save(room.id);
        return M.roomOf(this.world, room.id);
      },
      newId: M.newId,
      save: (roomId) => this.save(roomId),
    });
  }

  save(roomId = null) {
    if (!this.storage.set('world', this.world)) this.toast('The phone is full: the last change could not be saved.');
    this.emit('material:changed', { room: roomId });
    this.refresh();
  }
}
