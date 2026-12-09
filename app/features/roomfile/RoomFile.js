// Room files: a song's whole room as one .ripple file (older .briktion files still open), recordings and pictures included.
// Adds "Save as file" to an open room's top bar and "Open a room file" to the menu.
// Offers `roomfile`: text(roomId) → { name, title, text } (the room as .briktion text, files included).
// Saved data: none.

import { Feature, ui } from 'folio';
import { pack, unpack, renew, toBase64, fromBase64, fileName } from './bundle.js';

const { el } = ui;

export default class RoomFile extends Feature {
  start() {
    this.m = this.use('material');
    this.provide('roomfile', { text: (id) => this.text(id) });
    this.add('room.tools', { id: 'roomfile', label: 'Save as a file', icon: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>', order: 50, onClick: (id) => this.save(id) });
    this.add('header.buttons', { id: 'roomfile-open', label: 'Open a room file', icon: 'book', order: 30, onClick: () => this.open() });
  }

  async text(roomId) {
    const snap = this.m.snapshot(roomId);
    if (!snap) return null;
    const files = {};
    for (const media of this.m.M.mediaOf(this.m.world, roomId)) {
      const blob = await this.m.mediaBlob(media);
      if (blob) files[media] = { mime: blob.type || '', data: toBase64(new Uint8Array(await blob.arrayBuffer())) };
    }
    return { name: fileName(snap.room.title), title: snap.room.title, text: pack(snap, files) };
  }

  async save(roomId) {
    const out = await this.text(roomId);
    if (!out) return;
    const { name, title } = out;
    const blob = new Blob([out.text], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    this.toast(`Saved ${name}.`);
  }

  async open() {
    const file = await ui.filePicker('').pick();
    if (!file) return;
    let bundle;
    try { bundle = this.upgrade(unpack(await file.text())); } catch (e) { this.toast(e.message); return; }
    const exists = this.m.room(bundle.room.id);
    if (!exists) return this.adopt(bundle);
    const d = ui.dialog({ title: 'You already have this song', size: 'box', onClose: () => d.element.remove() });
    d.setContent(
      ui.hint(`"${exists.title}" is already here. Replace it with the file's version, or keep both?`),
      el('div', { class: 'row', style: 'justify-content:flex-end;gap:8px;margin-top:12px' },
        el('button', { type: 'button', class: 'btn', onclick: () => { d.close(); this.adopt(renew(bundle, this.m.newId)); } }, 'Keep both'),
        el('button', { type: 'button', class: 'btn primary', onclick: () => { d.close(); this.adopt(bundle); } }, 'Replace')));
    d.open();
  }

  // A first-version file, brought to today's shape (sections become markers, memos get takes...).
  upgrade(bundle) {
    if (bundle.format !== 'briktion/1') return bundle;
    const w = this.m.M.mend({ format: 1, rooms: [bundle.room], items: bundle.items, links: bundle.links });
    const room = w.rooms.find((r) => r.id === bundle.room.id);
    return { ...bundle, format: 'ripple/2', room, items: w.items.filter((i) => i.room === room.id), links: w.links.filter((l) => l.room === room.id), comments: w.comments.filter((c) => c.room === room.id) };
  }

  async adopt(bundle) {
    for (const [id, f] of Object.entries(bundle.files)) {
      try { await this.m.putMedia(id, new Blob([fromBase64(f.data)], { type: f.mime || '' })); } catch { /* skip a broken file */ }
    }
    const room = this.m.adopt(bundle);
    this.toast(`Opened "${room.title}".`);
    this.use('room')?.open(room.id);
  }
}
