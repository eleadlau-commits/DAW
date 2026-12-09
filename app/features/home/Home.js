// Home: the first screen. Every song stands as a pane of glass on a cylinder you turn by dragging,
// scrolling or with the arrow keys. A pane shows its title written down its edge, a glimpse of what
// is inside (a picture, a few lyric lines, the recordings on its time scale), its tags, and a bar
// for its length on a log scale whose head plays the latest draft. Unsorted comes first, for ideas
// with no song yet; a last pane starts a new song.
//
// Saved data: 'front' → the id of the pane last in front; 'skin' → the look; 'density' → how close
// the panes stand in Close panes (0 to 1).

import { Feature, ui, time } from 'folio';
import { arc, logShare, front, clarity, within } from './cylinder.js';
import { wordmark } from './logo.js';

const { el } = ui;
const W = 210; // pane width
const GAP = 30;
const mmss = (t) => { const s = Math.max(0, Math.round(t || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ICON = {
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  cyl: '<ellipse cx="12" cy="6" rx="8" ry="2.5"/><path d="M4 6v12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5V6"/><path d="M9 8.3v12M15 8.3v12"/>',
  panes: '<path d="M4 4l5 2v14l-5-2zM10 3l5 2v15l-5-2zM16 4l4 1.5v14L16 18z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>',
  account: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
};
// Skins: the same Home and rooms, dressed differently. Saved as 'skin'; the room reads
// html[data-skin] for its own look.
const SKINS = {
  cylinder: { name: 'Glass cylinder', about: 'Panes standing round a turning cylinder, soft light behind them.' },
  panes: { name: 'Close panes', about: 'Close up, like flicking through glass records in a crate: hover to lift one, click to pull it out.' },
};
// Close panes: every pane in the crate is turned this far from facing you, all the same way.
const CRATE_ANGLE = 54;
const densityName = (v) => (v < 0.25 ? 'Airy' : v < 0.6 ? 'Even' : v < 0.85 ? 'Close' : 'Packed');
const icon = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = ICON[name] || ''; return s; };

export default class Home extends Feature {
  start() {
    this.m = this.use('material');
    this.player = this.use('player');
    this.query = '';
    this.pos = 0;
    this.skin = SKINS[this.storage.get('skin', 'panes')] ? this.storage.get('skin', 'panes') : 'panes';
    document.documentElement.dataset.skin = this.skin;
    this.add('settings', { id: 'skin', title: 'Look', order: 5, render: () => this.skinSettings() });
    this.add('views', {
      id: 'home', label: 'Songs', icon: 'home', order: 10, start: true, hideTitle: true,
      mount: (container) => this.mount(container),
      render: () => this.draw(),
    });
    this.player?.onTick(() => this.ticks());
    document.addEventListener('keydown', (e) => this.key(e));
  }

  // ---- Building ----

  mount(container) {
    this.search = el('input', { type: 'search', class: 'hm-search', placeholder: 'Search songs and lyrics', 'aria-label': 'Search songs and lyrics',
      oninput: (e) => { this.query = e.target.value.trim().toLowerCase(); this.draw(); this.go(0, false); } });
    this.cyl = el('div', { class: 'hm-cyl' });
    this.scene = el('div', { class: 'hm-scene', 'data-own-swipe': '' }, this.cyl);
    this.info = el('div', { class: 'hm-info', 'aria-live': 'polite' });
    this.dots = el('div', { class: 'hm-dots', role: 'tablist', 'aria-label': 'Songs' });
    const nav = (dir, label) => el('button', { type: 'button', class: `hm-nav hm-${dir < 0 ? 'prev' : 'next'}`, 'aria-label': label, onclick: () => this.go(front(this.pos, this.panes.length) + dir) }, icon(dir < 0 ? 'left' : 'right'));
    this.root = el('div', { class: 'hm' },
      el('div', { class: 'hm-aura', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
      el('header', { class: 'hm-top' },
        el('div', { class: 'hm-brand' }, wordmark({ size: 34 })),
        el('label', { class: 'hm-find' }, icon('search'), this.search),
        this.skinPick = el('div', { class: 'hm-skins', role: 'group', 'aria-label': 'Look' },
          ...Object.entries(SKINS).map(([k, v]) => el('button', { type: 'button', class: 'hm-skin', 'data-skin': k, title: v.name, 'aria-label': v.name, onclick: () => this.setSkin(k) }, icon(k === 'cylinder' ? 'cyl' : 'panes')))),
        el('div', { class: 'hm-acts' },
          el('button', { type: 'button', class: 'hm-new', onclick: () => this.create() }, icon('plus'), el('span', {}, 'New song')),
          el('button', { type: 'button', class: 'hm-ib', title: 'Account', 'aria-label': 'Account', onclick: () => this.app.shell.openAccount?.() }, icon('account')),
          el('button', { type: 'button', class: 'hm-ib', title: 'Menu: settings, room files, about', 'aria-label': 'Menu', onclick: () => this.app.shell.openMenu() }, icon('menu')))),
      el('div', { class: 'hm-stage' }, nav(-1, 'Previous song'), this.scene, nav(1, 'Next song')),
      this.info, this.dots);
    container.append(this.root);
    this.markSkin();
    this.wire();
    new ResizeObserver(() => this.turn()).observe(this.scene);
  }

  // The panes in order: Unsorted, the songs (most recently worked on first), then New song.
  list() {
    const q = this.query;
    const songs = this.m.rooms().filter((r) => !q || r.title.toLowerCase().includes(q) || this.m.items(r.id).some((i) => (i.text || '').toLowerCase().includes(q)));
    const out = [];
    if (!q) out.push({ type: 'unsorted', room: this.m.unsorted() });
    for (const r of songs) out.push({ type: 'song', room: r });
    if (!q) out.push({ type: 'new' });
    return out;
  }

  draw() {
    if (!this.cyl || this.dragging) return;
    const pulledId = this.pulled != null ? this.panes?.[this.pulled]?.room?.id : null;
    this.pulled = null;
    const was = this.panes?.[front(this.pos, this.panes.length)];
    const wasId = was?.room?.id || was?.type;
    this.panes = this.list();
    this.parts = this.panes.map((p, i) => this.pane(p, i));
    this.cyl.replaceChildren(...this.parts);
    if (!this.query) {
      const want = wasId || this.storage.get('front', null);
      const i = this.panes.findIndex((p) => (p.room?.id || p.type) === want);
      this.pos = i >= 0 ? i : Math.min(1, this.panes.length - 1);
    } else this.pos = within(this.pos, this.panes.length);
    if (!this.query && !this.m.rooms().length) this.pos = this.panes.length - 1; // nothing yet: face "New song"
    this.dots.replaceChildren(...this.panes.map((p, i) => el('button', { type: 'button', role: 'tab', class: `hm-dot t-${p.type}`, 'aria-label': p.room ? (p.type === 'unsorted' ? 'Unsorted' : p.room.title) : 'New song', onclick: () => this.go(i) })));
    if (!this.panes.length) this.cyl.replaceChildren(el('p', { class: 'hm-none' }, `No song matches "${this.query}".`));
    this.addGhosts();
    // A pane that was pulled out stays out when its song changes (a new colour, say).
    if (pulledId) { const k = this.panes.findIndex((p) => p.room?.id === pulledId); if (k >= 0) this.pulled = k; }
    this.turn(true);
  }

  pane(p, i) {
    if (p.type === 'new') {
      return el('div', { class: 'hm-pane t-new', 'data-i': i },
        el('div', { class: 'hm-glass' }, el('div', { class: 'hm-newin' }, el('span', { class: 'hm-plus' }, icon('plus')), el('b', {}, 'New song'), el('small', {}, 'A room for one song'))));
    }
    const room = p.room;
    const items = this.m.items(room.id);
    const unsorted = p.type === 'unsorted';
    const pic = items.find((x) => x.kind === 'picture' && x.media && !x.binned);
    const img = el('img', { class: 'hm-pic', alt: '', draggable: 'false', hidden: true });
    if (pic) this.m.mediaUrl(pic.media).then((u) => { if (u) { img.src = u; img.hidden = false; } });
    const lyr = items.filter((x) => (x.kind === 'lyrics' || x.kind === 'words') && (x.text || '').trim() && !x.binned)
      .sort((a, b) => (b.kind === 'lyrics') - (a.kind === 'lyrics') || (this.m.anchorTime(a) ?? 1e9) - (this.m.anchorTime(b) ?? 1e9))
      .flatMap((x) => x.text.split('\n').filter((l) => l.trim()).slice(0, 2)).slice(0, 5);
    const len = this.m.length(room.id);
    const ruler = room.ruler;
    const span = Math.max(len, ruler?.seconds || 0, 1);
    const strips = items.filter((x) => x.kind === 'memo' && x.at != null && !x.binned)
      .map((x) => el('i', { style: `left:${(x.at / span) * 100}%;width:${Math.max(2, ((x.seconds || 3) / span) * 100)}%;top:${Math.min(5, x.lane || 0) * 7}px` }));
    const tags = (room.tags || []).map((t) => el('span', { class: 'hm-tag', style: `--tc:${t.color}` }, t.name));
    const f = room.finished;
    const counts = { memo: 0, lyrics: 0, words: 0, picture: 0 };
    for (const x of items) counts[x.kind] = (counts[x.kind] || 0) + 1;

    const glimpse = unsorted
      ? el('div', { class: 'hm-loose' },
        el('div', { class: 'hm-loosen' }, el('b', {}, String(items.length)), el('span', {}, items.length === 1 ? 'loose idea' : 'loose ideas')),
        el('div', { class: 'hm-quick' },
          el('button', { type: 'button', class: 'hm-q hm-rec', onclick: (e) => { e.stopPropagation(); this.capture('memo'); } }, icon('mic'), 'Record an idea'),
          el('button', { type: 'button', class: 'hm-q', onclick: (e) => { e.stopPropagation(); this.capture('words'); } }, icon('note'), 'Jot it down')))
      : el('div', { class: 'hm-glimpse' },
        el('div', { class: 'hm-lines' }, lyr.map((l) => el('p', {}, l))),
        strips.length ? el('div', { class: 'hm-tl', 'aria-hidden': 'true' }, strips) : null);

    const play = el('button', { type: 'button', class: 'hm-head', 'aria-label': f ? `Play the draft of ${room.title}` : 'No draft yet', title: f ? `Play the draft: ${f.name}` : 'No draft yet: add a finished track in the song', disabled: !f,
      onclick: (e) => { e.stopPropagation(); this.playDraft(room); } }, icon('play'));
    play.addEventListener('pointerdown', (e) => e.stopPropagation());
    // The pin on the pane's side: its height is the song's length (log scale); its head plays the
    // latest draft. A song that is still only a plan has a bare line, no head.
    const share = logShare(len);
    const pin = unsorted ? null : el('div', { class: `hm-pin${f ? ' has-head' : ''}`, title: len ? `${mmss(len)} long` : 'No length yet' },
      el('div', { class: 'hm-stem', style: `height:${Math.round(12 + share * 76)}%` }, f ? play : null),
      el('small', {}, len ? mmss(len) : ''));
    // The room's own canvas, in miniature, held on its pane (drawn by the room feature).
    const mini = this.use('room')?.miniature?.(room.id) || null;
    // The song's colour: tints its pane here and its whole room. Picked on a pulled-out pane.
    const tints = unsorted ? null : el('div', { class: 'hm-tints', role: 'group', 'aria-label': 'Colour' },
      [null, ...(this.m.ROOM_TINTS || [])].map((c) => {
        const b = el('button', { type: 'button', class: `hm-tint${(room.color || null) === c ? ' on' : ''}${c ? '' : ' none'}`, style: c ? `--c:${c}` : null,
          title: c ? 'Tint this song' : 'Clear glass', 'aria-label': c ? `Tint ${c}` : 'No tint',
          onclick: (e) => { e.stopPropagation(); this.m.updateRoom(room.id, { color: c }); } });
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        return b;
      }));
    const node = el('div', { class: `hm-pane t-${p.type}${f ? ' has-draft' : ''}${room.color ? ' tinted' : ''}${mini ? ' has-mini' : ''}`, 'data-i': i, 'data-room': room.id, style: room.color ? `--tint:${room.color}` : null },
      el('div', { class: 'hm-glass' },
        mini ? el('div', { class: 'hm-mini' }, mini) : null,
        img,
        el('h2', { class: 'hm-name' }, unsorted ? 'Unsorted' : room.title),
        el('div', { class: 'hm-side' },
          el('div', { class: 'hm-tags' }, unsorted ? el('span', { class: 'hm-badge' }, icon('inbox')) : tags),
          glimpse,
          unsorted ? null : el('div', { class: 'hm-counts' }, ...Object.entries(counts).filter(([, n]) => n).map(([k, n]) => el('span', { class: `k-${k}` }, el('i'), String(n)))),
          tints),
        pin));
    node.play = f ? play : null;
    return node;
  }

  // ---- Turning ----

  // Lays the panes round the cylinder for the turn position `pos`.
  turn(instant = false) {
    if (!this.cyl || !this.panes) return;
    if (this.skin === 'panes') return this.turnPanes(instant);
    const n = this.panes.length;
    const { step, radius } = arc(n, { width: W, gap: GAP });
    this.cyl.classList.toggle('instant', instant || !!this.dragging);
    this.cyl.style.transform = `translateZ(${-radius}px) rotateY(${-this.pos * step}deg)`;
    const f = front(this.pos, n);
    this.parts?.forEach((node, i) => {
      const d = i - this.pos;
      node.style.transform = `rotateY(${i * step}deg) translateZ(${radius}px)`;
      node.style.setProperty('--clear', clarity(d).toFixed(3));
      node.classList.toggle('front', i === f);
      node.style.pointerEvents = Math.abs(d) > 3.5 ? 'none' : '';
      node.setAttribute('aria-hidden', String(i !== f));
    });
    [...this.dots.children].forEach((d, i) => d.classList.toggle('on', i === f));
    this.drawInfo(this.panes[f]);
  }

  // Close panes: an archive of glass records seen from close up. Every pane is turned by the same
  // angle, parallel to the next, like records in a crate seen from the corner: none of them points
  // at the centre. Hovering lifts a pane a little out of the crate; clicking pulls it out along its
  // own plane, still at that angle, and only then shows what is on it. Clicking it again opens it.
  // Density (Settings → Look) sets how close the panes stand.
  turnPanes(instant) {
    const n = this.panes.length;
    const W = this.scene.clientWidth || 1000;
    const PW = this.parts?.[0]?.offsetWidth || 400;
    const gap = this.paneGap(PW);
    this.cyl.classList.toggle('instant', instant || !!this.dragging);
    this.cyl.style.transform = 'none';
    this.cyl.style.setProperty('--hover-out', `${Math.round(PW * 0.1)}px`);
    this.cyl.style.setProperty('--pull-out', `${Math.round(PW * 0.5)}px`);
    // A pulled pane also comes straight toward you, in front of the whole crate (scaled back so it
    // still fits the window).
    this.cyl.style.setProperty('--pull-lift', `${Math.round(PW * 0.9)}px`);
    const f = front(this.pos, n);
    if (this.pulled != null && this.pulled >= n) this.pulled = null;
    // The pulled pane comes out toward you and to the right; start the row a little left so it
    // ends up in the middle of the window.
    const shiftX = -PW * 0.5 * Math.cos((CRATE_ANGLE * Math.PI) / 180) * (this.pulled != null ? 1 : 0.4);
    const place = (node, d) => {
      const x = d * gap + shiftX;
      node.style.transform = `translateX(${x.toFixed(1)}px) translateZ(var(--lift, 0px)) scale(var(--ps, 1)) rotateY(${-CRATE_ANGLE}deg) translateX(var(--out, 0px))`;
      return x;
    };
    this.parts?.forEach((node, i) => {
      const x = place(node, i - this.pos);
      const pulled = i === this.pulled;
      node.style.setProperty('--clear', clarity((i - this.pos) * 0.12).toFixed(3));
      node.classList.toggle('front', pulled);
      node.classList.toggle('pulled', pulled);
      node.style.pointerEvents = Math.abs(x) > W / 2 + PW ? 'none' : '';
      node.setAttribute('aria-hidden', String(!pulled && i !== f));
    });
    for (const g of this.ghosts || []) {
      place(g.node, g.i - this.pos);
      g.node.style.opacity = String(Math.max(0, 0.55 - Math.abs(g.i < 0 ? g.i : g.i - (n - 1)) * 0.035));
    }
    [...this.dots.children].forEach((d, i) => d.classList.toggle('on', i === f));
    this.drawInfo(this.panes[this.pulled ?? f]);
  }

  // Space between panes in the crate, from the density setting (0 = airy, 1 = tightly packed).
  paneGap(PW) {
    const d = Math.max(0, Math.min(1, Number(this.storage.get('density', 0.5))));
    return Math.max(10, PW * (0.42 - 0.35 * d));
  }

  pull(i) {
    if (this.skin !== 'panes') return;
    this.pulled = i;
    if (i != null) this.go(i); else this.turn();
  }

  // Empty sleeves past both ends of the crate (Close panes only).
  addGhosts() {
    this.ghosts = [];
    if (this.skin !== 'panes' || !this.panes?.length) return;
    const n = this.panes.length;
    for (let k = 1; k <= 16; k++) {
      for (const i of [-k, n - 1 + k]) {
        const node = el('div', { class: 'hm-pane hm-ghost', 'aria-hidden': 'true' }, el('div', { class: 'hm-glass' }));
        this.ghosts.push({ node, i });
        this.cyl.append(node);
      }
    }
  }

  // How far a drag moves the turn by one pane.
  unit() { return this.skin === 'panes' ? this.paneGap(this.parts?.[0]?.offsetWidth || 400) : W * 0.9; }

  setSkin(k) {
    if (!SKINS[k] || k === this.skin) return;
    this.skin = k;
    this.storage.set('skin', k);
    document.documentElement.dataset.skin = k;
    this.markSkin();
    this.draw();
  }

  markSkin() {
    for (const b of this.skinPick?.children || []) b.classList.toggle('on', b.dataset.skin === this.skin);
  }

  skinSettings() {
    const dens = Number(this.storage.get('density', 0.5));
    const out = el('output', { class: 'hm-dens-v' }, densityName(dens));
    return el('div', { class: 'hm-skinset' }, Object.entries(SKINS).map(([k, v]) => el('label', { class: 'hm-skinrow' },
      el('input', { type: 'radio', name: 'ripple-skin', value: k, checked: k === this.skin, onchange: () => this.setSkin(k) }),
      el('span', {}, el('b', {}, v.name), el('small', {}, v.about)))),
      el('label', { class: 'hm-dens' }, el('span', {}, el('b', {}, 'Pane density'), el('small', {}, 'How close the panes stand in Close panes.')),
        el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: dens, 'aria-label': 'Pane density',
          oninput: (e) => { const v = Number(e.target.value); this.storage.set('density', v); out.textContent = densityName(v); if (this.skin === 'panes') this.turn(true); } }),
        out));
  }

  go(i, remember = true) {
    const n = this.panes?.length || 0;
    this.pos = front(i, n);
    this.turn();
    const p = this.panes?.[this.pos];
    if (remember && p) this.storage.set('front', p.room?.id || p.type);
  }

  drawInfo(p) {
    if (!p) { this.info.replaceChildren(); return; }
    if (p.type === 'new') { this.info.replaceChildren(el('b', {}, 'Start a song'), el('span', {}, 'Click the pane, or press Enter')); return; }
    const room = p.room;
    const n = this.m.items(room.id).length;
    if (p.type === 'unsorted') { this.info.replaceChildren(el('b', {}, 'Unsorted'), el('span', {}, `${n} loose idea${n === 1 ? '' : 's'} · open to sort them into songs`)); return; }
    const method = this.m.method(room.method);
    this.info.replaceChildren(el('b', {}, room.title),
      el('span', {}, [method?.name, `worked on ${time.ago ? time.ago(room.updated) : new Date(room.updated).toLocaleDateString()}`, room.shared ? 'shared' : null].filter(Boolean).join(' · ')));
  }

  wire() {
    const sc = this.scene;
    sc.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const start = { x: e.clientX, pos: this.pos, t: performance.now() };
      const pane = e.target.closest('.hm-pane'); // (pointer capture makes the release land on the scene)
      let moved = false; let last = { x: e.clientX, t: start.t }; let v = 0;
      sc.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dx = ev.clientX - start.x;
        if (!moved && Math.abs(dx) < 6) return;
        moved = true; this.dragging = true; if (this.pulled != null) { this.pulled = null; }
        const now = performance.now();
        v = (ev.clientX - last.x) / Math.max(1, now - last.t);
        last = { x: ev.clientX, t: now };
        this.pos = within(start.pos - dx / this.unit(), this.panes.length, 0.6);
        this.turn(true);
      };
      const up = (ev) => {
        sc.removeEventListener('pointermove', mv); sc.removeEventListener('pointerup', up); sc.removeEventListener('pointercancel', up);
        this.dragging = false;
        if (moved) { this.go(this.pos - v * (this.skin === 'panes' ? 4.5 : 3.2)); return; }
        if (ev.type !== 'pointerup') return;
        if (this.skin === 'panes') {
          if (!pane || pane.classList.contains('hm-ghost')) { if (this.pulled != null) this.pull(null); return; }
          const i = Number(pane.dataset.i);
          if (i === this.pulled) this.openPane(i); else this.pull(i);
          return;
        }
        if (!pane) return;
        const i = Number(pane.dataset.i);
        if (i === front(this.pos, this.panes.length)) this.openPane(i); else this.go(i);
      };
      sc.addEventListener('pointermove', mv); sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);
    });
    sc.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      this.pos = within(this.pos + d / (this.skin === 'panes' ? Math.max(40, this.unit() * 1.2) : 260), this.panes.length, 0.4);
      this.dragging = true; this.turn(true); this.dragging = false;
      clearTimeout(this.wheelT);
      this.wheelT = setTimeout(() => this.go(this.pos), 140);
    }, { passive: false });
  }

  key(e) {
    if (!this.root?.isConnected || !this.root.getClientRects().length || this.use('room')?.current || document.querySelector('dialog[open]')) return;
    if (e.target.matches?.('input, textarea, select')) { if (e.key === 'Escape') e.target.blur(); return; }
    const f = front(this.pos, this.panes?.length || 0);
    const panes = this.skin === 'panes';
    if (panes && e.key === 'Escape' && this.pulled != null) this.pull(null);
    else if (panes && e.key === 'Enter') { if (this.pulled === f) this.openPane(f); else this.pull(f); }
    else if (e.key === 'ArrowRight') panes && this.pulled != null ? this.pull(f + 1) : this.go(f + 1);
    else if (e.key === 'ArrowLeft') panes && this.pulled != null ? this.pull(f - 1) : this.go(f - 1);
    else if (e.key === 'Home') this.go(0);
    else if (e.key === 'End') this.go(this.panes.length - 1);
    else if (e.key === 'Enter') this.openPane(f);
    else if (e.key === '/') { e.preventDefault(); this.search.focus(); return; }
    else if (e.key === ' ' && this.panes[f]?.room?.finished) this.playDraft(this.panes[f].room);
    else return;
    e.preventDefault();
  }

  // ---- Doing ----

  openPane(i) {
    const p = this.panes[i];
    if (!p) return;
    if (p.type === 'new') return this.create();
    const room = this.use('room');
    if (!room) return this.toast('The room view is switched off.');
    this.storage.set('front', p.room.id);
    const node = this.parts[i];
    node.classList.add('opening');
    this.root.classList.add('leaving');
    setTimeout(() => { room.open(p.room.id); node.classList.remove('opening'); this.root.classList.remove('leaving'); }, 240);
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
      if (!node.play) continue;
      const on = !!s?.playing && s.key === `finished:${node.dataset.room}`;
      if (node.play.classList.contains('on') !== on) { node.play.classList.toggle('on', on); node.play.replaceChildren(icon(on ? 'pause' : 'play')); }
    }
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

  create() {
    const methods = this.m.methods();
    let chosen = methods[0]?.id || 'seed-to-song';
    const d = ui.dialog({ title: 'New song', size: 'box', className: 'hm-newsong', onClose: () => d.element.remove() });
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
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    d.setContent(
      el('label', { class: 'label', for: 'new-song-title' }, 'Title'), name,
      methods.length > 1 ? [el('p', { class: 'label' }, 'Method'), el('div', { class: 'method-list' }, cards)] : null,
      el('div', { class: 'row hm-new-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: go }, 'Open the room')));
    d.open();
    setTimeout(() => name.focus(), 30);
  }
}
