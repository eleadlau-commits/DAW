// Ripple files (.ripple): songs, albums, collections or everything, in one file with two layers:
// the writing (the whole room) and the listening (the finished drafts, covers and order). Saved as a
// full workspace or a listening copy (layers.js, zip.js). Older JSON files (ripple/2, .briktion) still
// open (bundle.js).
// Adds "Save as a file" to an open room's top bar and "Open a room file" to the menu.
// Offers `roomfile`: text(roomId) → { name, title, text } (one room as ripple/2 JSON, for Lite);
// saveMany(roomIds, title, kind) → asks full or listening, then saves.
// Saved data: none.

import { Feature, ui } from 'folio';
import { pack, unpack, renew, toBase64, fromBase64, fileName } from './bundle.js';
import { zip, unzip, isZip } from './zip.js';
import { plan, entries, read, roomFromTrack } from './layers.js';

const { el } = ui;

export default class RoomFile extends Feature {
  start() {
    this.m = this.use('material');
    this.provide('roomfile', { text: (id) => this.text(id), saveMany: (ids, title, kind) => this.saveMany(ids, title, kind) });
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

  save(roomId) {
    const room = this.m.room(roomId);
    if (room) this.saveMany([roomId], room.title, 'song');
  }

  // Asks which copy, then saves: the full workspace, or a listening copy (just the drafts and covers).
  saveMany(roomIds, title, kind = 'song') {
    const ids = roomIds.filter((id) => this.m.room(id));
    if (!ids.length) return this.toast('Nothing to save.');
    const what = kind === 'song' ? 'this song' : `"${title}" (${ids.length} song${ids.length === 1 ? '' : 's'})`;
    const d = ui.dialog({ title: 'Save as a file', size: 'box', className: 'rf-save', onClose: () => d.element.remove() });
    const pick = (mode, head, body) => el('button', { type: 'button', class: 'rf-choice', onclick: () => { d.close(); this.write(ids, title, kind, mode); } }, el('b', {}, head), el('span', {}, body));
    d.setContent(
      ui.hint(`One .ripple file holding ${what}.`),
      el('div', { class: 'rf-choices' },
        pick('full', 'Full workspace', 'Everything: every take, lyric, note, picture and comment, plus the drafts. Opens as it is now.'),
        pick('listening', 'Listening copy', 'Just the finished drafts, in order, with album covers. Small, for listening.')));
    d.open();
  }

  async write(ids, title, kind, mode) {
    const snapshots = ids.map((id) => this.m.snapshot(id)).filter(Boolean);
    const p = plan({ kind, title, snapshots, mode, mediaOf: (s) => [...this.m.M.mediaOf(this.m.world, s.room.id)] });
    const files = new Map();
    for (const id of p.media) {
      const blob = await this.m.mediaBlob(id);
      if (blob) files.set(id, { mime: blob.type || '', bytes: new Uint8Array(await blob.arrayBuffer()) });
    }
    const name = fileName(mode === 'listening' ? `${title} (listening)` : title);
    await this.deliver(new Blob([zip(entries(p, files))], { type: 'application/zip' }), name, title);
  }

  async deliver(blob, name, title) {
    const file = new File([blob], name, { type: blob.type });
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
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isZip(bytes)) {
      let got;
      try { got = read(await unzip(bytes)); } catch (e) { this.toast(e.message || 'This isn\'t a Ripple file.'); return; }
      return this.openMany(got);
    }
    let bundle;
    try { bundle = this.upgrade(unpack(new TextDecoder().decode(bytes))); } catch (e) { this.toast(e.message); return; }
    const exists = this.m.room(bundle.room.id);
    if (!exists) return this.adopt(bundle);
    const d = ui.dialog({ title: 'You already have this song', size: 'box', onClose: () => d.element.remove() });
    d.setContent(
      ui.hint(`"${exists.title}" is already here. Replace it with the file's version, or keep both?`),
      el('div', { class: 'row', style: 'justify-content:flex-end;gap:8px;margin-top:12px' },
        el('button', { type: 'button', class: 'btn', onclick: () => { d.close(); this.adopt(renew(bundle, this.m.M.newId)); } }, 'Keep both'),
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

  // A version-3 file: every song in it, from its writing layer, or from its listening layer alone.
  async openMany(got) {
    const songs = got.songs.map((x) => x.snapshot || roomFromTrack(x.track));
    const clash = songs.filter((sn) => this.m.room(sn.room.id));
    const go = async (copy) => {
      for (const [id, f] of got.files) { try { await this.m.putMedia(id, new Blob([f.bytes], { type: f.mime })); } catch { /* skip a broken file */ } }
      let last = null;
      // One map for the whole file: copied songs of one album stay one album, with one cover.
      const map = new Map();
      for (const sn of songs) {
        let snap = sn;
        if (copy && this.m.room(sn.room.id)) {
          // A copy with fresh ids; its files are stored again under the new ids.
          const used = [...this.m.M.mediaOf({ rooms: [sn.room], items: sn.items, links: [], comments: [] }, sn.room.id)];
          snap = renew({ ...sn, files: Object.fromEntries(used.map((id) => [id, {}])) }, this.m.M.newId, map);
          for (const old of used) {
            const f = got.files.get(old);
            if (f && map.has(old) && !(await this.m.mediaBlob(map.get(old)))) await this.m.putMedia(map.get(old), new Blob([f.bytes], { type: f.mime }));
          }
        }
        last = this.m.adopt(snap);
      }
      const listening = !got.layers.includes('writing');
      this.toast(songs.length === 1 ? `Opened "${last?.title}"${listening ? ' (listening copy: just the draft)' : ''}.` : `Opened ${songs.length} songs from "${got.title}"${listening ? ' (listening copy: just the drafts)' : ''}.`);
      if (songs.length === 1 && last) this.use('room')?.open(last.id);
    };
    if (!clash.length) return go(false);
    const d = ui.dialog({ title: clash.length === 1 ? 'You already have this song' : 'You already have some of these songs', size: 'box', onClose: () => d.element.remove() });
    d.setContent(
      ui.hint(clash.length === 1 ? `"${clash[0].room.title}" is already here. Replace it with the file's version, or keep both?` : `${clash.length} of the ${songs.length} songs are already here. Replace them with the file's versions, or keep both?`),
      el('div', { class: 'row', style: 'justify-content:flex-end;gap:8px;margin-top:12px' },
        el('button', { type: 'button', class: 'btn', onclick: () => { d.close(); go(true); } }, 'Keep both'),
        el('button', { type: 'button', class: 'btn primary', onclick: () => { d.close(); go(false); } }, 'Replace')));
    d.open();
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
