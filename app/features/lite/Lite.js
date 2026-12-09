// Lite: opens the song in Ripple Lite, the arrangement DAW, for tracks, mixing and export.
// Adds "Open in Lite" to an open room's top bar (web only: the phone app can't talk to another
// window) and a Lite section in Settings for Lite's address.
// Saved data: 'url' → Lite's address ('' for Lite's own site).

import { Feature, ui } from 'folio';
import { liteUrl, originOf, courier } from './handoff.js';

const { el } = ui;
const WAIT_MS = 30_000;

export default class Lite extends Feature {
  start() {
    if (this.native) return;
    this.add('room.tools', {
      id: 'lite',
      label: 'Open in Lite',
      icon: '<path d="M4 7h10M4 12h16M4 17h7"/><path d="M17 4l3 3-3 3"/>',
      order: 45,
      onClick: (id) => this.send(id),
    });
    this.add('settings', { id: 'lite', title: 'Ripple Lite', order: 60, render: () => this.settings() });
  }

  // Opens Lite first, while the click still counts (so the browser doesn't block the window),
  // then packs the song and hands it over when Lite says it is ready.
  async send(roomId) {
    const files = this.use('roomfile');
    if (!files) { this.toast('Room files are needed to open a song in Lite.'); return; }
    const href = liteUrl(this.storage.get('url', ''));
    const win = window.open(href, '_blank');
    if (!win) { this.toast('The browser blocked the Lite window. Allow pop-ups for this site and try again.'); return; }
    const origin = originOf(href);
    const c = courier(win, origin, () => this.toast('Opened in Lite. Save from Lite to keep its changes.'));
    const onMessage = (e) => { c.message(e); if (c.sent) stop(); };
    const timer = setTimeout(() => { stop(); if (!c.sent) this.toast('Lite didn\'t answer. Is it open?'); }, WAIT_MS);
    const stop = () => { clearTimeout(timer); window.removeEventListener('message', onMessage); };
    window.addEventListener('message', onMessage);
    try {
      const out = await files.text(roomId);
      if (!out) { stop(); win.close(); return; }
      c.song({ text: out.text, name: out.name });
      if (c.sent) stop();
    } catch (e) {
      stop();
      win.close();
      this.toast(`Couldn't pack the song: ${e.message}`);
    }
  }

  settings() {
    const input = el('input', {
      type: 'url', class: 'input', placeholder: 'Ripple Lite\'s own site', value: this.storage.get('url', ''),
      onchange: (e) => this.storage.set('url', e.target.value.trim()),
    });
    return el('div', {},
      el('p', { class: 'hint' }, '"Open in Lite" in a room sends the song to Ripple Lite for tracks, mixing and export. Leave the address empty to use Lite\'s own site.'),
      input);
  }
}
