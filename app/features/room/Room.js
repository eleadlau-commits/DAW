// Room: one song's workspace, full screen. An endless canvas holding the song's time scale (the
// ruler, at any angle, with its sections), recording strips (on the ruler in lanes, or free),
// lyric and text boxes (hung on a moment of the ruler or of a recording, or free) and pictures.
// Laid out like a desktop editor: a tool rail, an options bar, and docked panels, one per job:
// Properties (what it is), Transform (where it sits, how it is turned), Appearance (how it looks),
// Objects (everything in the room); and a Comments dock of its own (comment layers, comments).
// Comments are objects on the canvas too (notes.js), anchored to anything or floating.
//
// Offers `room`: open(roomId), close(). Defines `room.tools` ({ id, label, icon, order, onClick(roomId) }).
// Saved data: 'view' → { [roomId]: { x, y, z } } (where each room was last looked at), 'panel' (docks
// shown or not), 'folded' (folded property groups), 'docks' (which panels are shut, folded, iconic),
// 'commentLook' ('pins' or 'cards').

import { Feature, ui } from 'folio';
import { Canvas, drag } from './canvas.js';
import * as G from './geometry.js';
import { makeRuler, makeStrip, makeBox, makePicture, mmss } from './objects.js';
import { propertiesPanel, objectsPanel, setFolds } from './panel.js';
import { transformPanel } from './transform.js';
import { appearancePanel, stripLook } from './appearance.js';
import { commentLayersPanel, commentsListPanel, anchorLabel } from './comments.js';
import { drawNotes, placeComment, commentHere } from './notes.js';
import { Docks } from './dock.js';
import { RotateTool } from './rotate.js';
import { icon } from './icons.js';
import { shrink, audioDuration } from './files.js';
import { miniature } from './miniature.js';

const { el } = ui;
const NS = 'http://www.w3.org/2000/svg';

export default class Room extends Feature {
  start() {
    this.m = this.use('material');
    this.player = this.use('player');
    this.views = this.storage.get('view', {});
    this.panelOpen = this.storage.get('panel', true);
    this.folded = new Set(this.storage.get('folded', []));
    this.commentFilter = 'all';
    this.commentLook = this.storage.get('commentLook', 'pins');
    this.defineSlot('room.tools', 'A button in an open room\'s top bar: { id, label, icon, order, onClick(roomId) }.');
    const self = this;
    this.provide('room', {
      open: (id) => this.open(id), close: () => this.close(), get current() { return self.cur?.id || null; },
      // The room's canvas in miniature (an <svg>, or null when it is empty), for its pane on Home.
      miniature: (id) => { const r = this.m.room(id); return r ? miniature(r, this.m.items(id)) : null; },
    });
    this.on('material:changed', ({ room, quiet }) => { if (this.cur && (!room || room === this.cur.id)) this.redraw({ quiet }); });
    this.player?.onTick((s) => this.tick(s));
    document.addEventListener('keydown', (e) => this.key(e));
    window.addEventListener('hashchange', () => this.fromHash());
    this.on('app:ready', () => this.fromHash());
  }

  fromHash() {
    const m = location.hash.match(/^#song-(.+)$/);
    if (m && this.m.room(m[1]) && this.cur?.id !== m[1]) this.open(m[1]);
    if (!m && this.cur) this.close({ fromHash: true });
  }

  // ---- Opening and closing ----

  open(roomId) {
    const room = this.m.room(roomId);
    if (!room) return;
    if (this.cur) this.teardown();
    this.cur = { id: roomId, sel: room.kind === 'unsorted' ? null : { type: 'ruler' }, tool: 'select', parts: new Map(), draft: new Map() };
    // On a phone the panel is a sheet over the canvas: it starts closed.
    this.phone = matchMedia('(max-width: 680px)').matches;
    if (this.phone) this.panelOpen = false;
    this.build(room);
    this.tools.select.classList.add('on');
    this.app.shell.showScreen('room', this.node);
    if (location.hash !== `#song-${roomId}`) history.pushState(null, '', `#song-${roomId}`);
    requestAnimationFrame(() => {
      const v = this.views[roomId];
      if (v) { this.canvas.x = v.x; this.canvas.y = v.y; this.canvas.z = v.z; this.canvas.apply(); } else this.fit();
      this.redraw();
    });
  }

  close({ fromHash = false } = {}) {
    if (!this.cur) return;
    this.teardown();
    this.app.shell.hideScreen('room');
    if (!fromHash && location.hash.startsWith('#song-')) history.pushState(null, '', location.pathname + location.search);
    this.refresh();
  }

  teardown() {
    const c = this.cur;
    if (this.canvas) this.views[c.id] = { x: Math.round(this.canvas.x), y: Math.round(this.canvas.y), z: Math.round(this.canvas.z * 1000) / 1000 };
    this.storage.set('view', this.views);
    this.rotate?.close();
    if (this.player?.state.playing && this.player.state.roomId === c.id) this.player.pause();
    this.resizeObs?.disconnect();
    this.cur = null;
  }

  // ---- Building the screen ----

  build(room) {
    const id = room.id;
    const b = (name, label, fn, cls = '') => el('button', { type: 'button', class: `rp-tb ${cls}`, title: label, 'aria-label': label, onclick: fn }, icon(name));
    this.titleEl = el('input', { class: 'rp-title', id: 'rp-title', value: room.title, 'aria-label': 'Song title', maxlength: '120',
      onchange: (e) => this.m.renameRoom(id, e.target.value), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
    this.timeEl = el('span', { class: 'rp-time' }, '0:00');
    this.playBtn = el('button', { type: 'button', class: 'rp-play', title: 'Play the song (Space)', 'aria-label': 'Play the song', onclick: () => this.playSong() }, icon('play'));
    this.tools = {
      select: b('select', 'Select and move (V)', () => this.setTool('select')),
      hand: b('hand', 'Pan the canvas (H, or hold Space)', () => this.setTool('hand')),
      rotate: b('rotate', 'Rotate tool (R): turn the time scale or what is selected to any angle', () => this.setTool('rotate')),
      comment: b('comment', 'Comment tool (C): click anything to comment on it, or empty canvas for a floating comment', () => this.setTool('comment')),
    };
    this.undoBtn = b('undo', 'Undo (Ctrl+Z)', () => this.m.undo(id));
    this.redoBtn = b('redo', 'Redo (Ctrl+Shift+Z)', () => this.m.redo(id));
    this.zoomEl = el('button', { type: 'button', class: 'rp-zoom', title: 'Fit everything (0)', onclick: () => this.fit() }, '100%');
    // Laid out like a desktop editor: a tool rail on the left (tools, then things to add), an options
    // bar along the top that changes with the selection, and a docked panel on the right with tabs.
    const add = (kind, label, fn, cls = '') => el('button', { type: 'button', class: `rp-tb rp-add k-${kind} ${cls}`, title: label, 'aria-label': label, onclick: fn }, icon(kind));
    const extra = this.slot('room.tools').map((t) => b(t.icon || 'more', t.label, () => t.onClick(id)));

    this.railFoot = el('div', { class: 'rp-rail-foot' });
    this.left = el('nav', { class: 'rp-left', 'aria-label': 'Tools' },
      el('button', { type: 'button', class: 'rp-home', title: 'Back to all songs (Esc)', 'aria-label': 'Back to all songs', onclick: () => this.close() }, icon('back')),
      el('div', { class: 'rp-rail-group' }, ...Object.values(this.tools)),
      el('div', { class: 'rp-rail-group' },
        add('memo', 'Record a take', () => this.record(), 'rp-rec'),
        add('lyrics', 'Add lyrics', () => this.addText('lyrics')),
        add('words', 'Add a note', () => this.addText('words')),
        add('picture', 'Add a picture', () => this.addPicture()),
        add('audio', 'Add an audio file', () => this.addAudio())),
      this.railFoot);
    this.options = el('div', { class: 'rp-group rp-options' });
    this.top = el('header', { class: 'rp-top' },
      el('div', { class: 'rp-group rp-transport' }, this.playBtn, this.timeEl),
      el('div', { class: 'rp-group rp-name' }, this.titleEl),
      this.options,
      el('div', { class: 'rp-group rp-hist' }, this.undoBtn, this.redoBtn, b('minus', 'Zoom out (−)', () => this.canvas.zoomBy(1 / 1.25)), this.zoomEl, b('plus', 'Zoom in (+)', () => this.canvas.zoomBy(1.25))),
      el('div', { class: 'rp-group rp-more' }, ...extra, this.windowButton(), b('panel', 'Show or hide the panels (P)', () => this.togglePanel(), 'rp-ptoggle')));

    this.stage = el('div', { class: 'rp-stage', 'data-own-swipe': '' });
    this.lines = document.createElementNS(NS, 'svg');
    this.lines.classList.add('rp-lines');
    this.canvas = new Canvas(this.stage, {
      onChange: (cv) => { this.zoomEl.textContent = `${Math.round(cv.z * 100)}%`; this.rotate?.position(); },
      canPan: (e) => this.cur?.tool === 'hand' || this.spaceDown || e.button === 1,
    });
    // Each item's force field: a soft, misty glow on the canvas behind it.
    this.fieldLayer = el('div', { class: 'rp-fields', 'aria-hidden': 'true' });
    this.canvas.world.append(this.fieldLayer, this.lines);
    this.layer = el('div', { class: 'rp-objects' });
    this.noteLayer = el('div', { class: 'rp-notes' });
    this.canvas.world.append(this.layer, this.noteLayer);
    // The Comment tool takes the click before anything under it does.
    this.stage.addEventListener('pointerdown', (e) => {
      if (this.cur?.tool !== 'comment' || e.button !== 0 || e.target.closest('.rp-cm, .rt-bar, .rp-fab')) return;
      e.stopPropagation(); e.preventDefault();
      placeComment(this, e);
    }, true);
    this.stage.addEventListener('emptyclick', () => { if (this.cur.tool === 'select') this.select(null); });
    this.stage.addEventListener('dragover', (e) => e.preventDefault());
    this.stage.addEventListener('drop', (e) => this.dropFiles(e));

    this.docks = new Docks({
      docks: [
        { id: 'comments', label: 'Comments', panels: [{ id: 'clayers', title: 'Comment layers', icon: 'layers' }, { id: 'comments', title: 'Comments', icon: 'comment' }] },
        { id: 'inspect', label: 'Inspector', panels: [
          { id: 'props', title: 'Properties', icon: 'gear' }, { id: 'transform', title: 'Transform', icon: 'move' },
          { id: 'look', title: 'Appearance', icon: 'tint' }, { id: 'objects', title: 'Objects', icon: 'stack' }] },
      ],
      render: (id) => this.renderDockPanel(id),
      state: this.storage.get('docks', {}),
      save: (st) => this.storage.set('docks', st),
    });
    this.panel = this.docks.node;
    this.panel.classList.add('rp-panel');
    this.panel.setAttribute('aria-label', 'Panels');
    this.fab = el('button', { type: 'button', class: 'rp-fab', 'aria-label': 'Show the panels', onclick: () => this.togglePanel() }, icon('panel'));
    this.stage.append(this.fab);
    this.node = el('div', { class: `rp-room${this.panelOpen ? '' : ' no-panel'}` }, this.left, el('div', { class: 'rp-main' }, this.top, this.stage), this.panel);
    this.rotate = new RotateTool(this);
    this.resizeObs = new ResizeObserver(() => this.rotate?.position());
    this.resizeObs.observe(this.stage);
  }

  // ---- Drawing ----

  get room() { return this.cur && this.m.room(this.cur.id); }

  // An item as it is now, including where it is being dragged to.
  view(item) {
    const d = this.cur.draft.get(item.id);
    return d ? { ...item, ...d, anchor: d.anchor !== undefined ? d.anchor : item.anchor } : item;
  }

  rulerNow() {
    const d = this.cur.draft.get('ruler');
    return d ? { ...this.room.ruler, ...d } : this.room.ruler;
  }

  redraw({ quiet = false } = {}) {
    const c = this.cur;
    const room = this.room;
    if (!c || !room) return;
    if (this.titleEl !== document.activeElement) this.titleEl.value = room.title;
    this.tint(room);
    this.undoBtn.disabled = !this.m.canUndo(room.id);
    this.redoBtn.disabled = !this.m.canRedo(room.id);
    this.drawLeft(room);
    this.layout();
    // Typing in the panel comes as quiet changes: the panel keeps its focus and isn't redrawn.
    if (!(quiet && this.panel.contains(document.activeElement))) this.drawPanels();
  }

  // The song's colour (room.color, set on its pane or in the panel) tints the whole room: the
  // accent, the canvas wash and the force fields.
  tint(room) {
    const st = this.node.style;
    if (room.color) {
      st.setProperty('--tint', room.color);
      st.setProperty('--accent', room.color);
      st.setProperty('--accent-soft', `color-mix(in srgb, ${room.color} 16%, transparent)`);
    } else for (const k of ['--tint', '--accent', '--accent-soft']) st.removeProperty(k);
    this.node.classList.toggle('tinted', !!room.color);
  }

  drawLeft(room) {
    const p = this.m.progress(room.id);
    this.railFoot.replaceChildren(
      el('div', { class: 'rp-lfate', title: `${p.fates.song} in the song · ${p.fates.feeding} feeding it · ${p.fates.loose} undecided · ${p.fates.bin} in the bin` },
        ...['song', 'feeding', 'loose', 'bin'].map((f) => el('i', { class: `f-${f}`, style: `flex:${p.fates[f] || 0}` }))));
    this.drawOptions(room);
  }

  // The options bar: what is selected, and the few things you do to it most.
  drawOptions(room = this.room) {
    if (!this.options || !room) return;
    const sel = this.cur?.sel;
    const b = (name, label, fn) => el('button', { type: 'button', class: 'rp-ob', title: label, onclick: fn }, icon(name), el('span', {}, label.replace(/ \(.*\)$/, '')));
    const names = { memo: 'Recording', lyrics: 'Lyrics', words: 'Note', picture: 'Picture' };
    let kind; let angle = null; const acts = [];
    if (sel?.type === 'item') {
      const it = this.m.item(sel.id);
      if (!it) { this.options.replaceChildren(); return; }
      kind = names[it.kind];
      angle = this.cur.parts.get(it.id)?.pos?.angle ?? it.angle ?? 0;
      acts.push(b('rotate', 'Rotate (R)', () => this.setTool('rotate')));
      if (angle) acts.push(b('fit', 'Level', () => this.m.updateItem(it.id, { angle: 0 })));
      acts.push(b('trash', 'Delete (Del)', () => this.removeSelected()));
    } else if (sel?.type === 'comment') {
      kind = 'Comment';
      acts.push(b('trash', 'Delete (Del)', () => this.removeSelected()));
    } else if (sel?.type === 'marker') {
      kind = 'Section';
      acts.push(b('trash', 'Delete (Del)', () => this.removeSelected()));
    } else if (room.kind !== 'unsorted') {
      kind = sel?.type === 'ruler' ? 'Time scale' : 'Song';
      angle = room.ruler.angle;
      acts.push(b('rotate', 'Rotate (R)', () => { this.select({ type: 'ruler' }); this.setTool('rotate'); }));
      acts.push(b('fit', 'Fit (0)', () => this.fit()));
    } else kind = 'Unsorted';
    this.options.replaceChildren(el('span', { class: 'rp-okind' }, kind),
      angle != null ? el('span', { class: 'rp-oangle', title: 'Angle' }, `${Math.round(angle * 10) / 10}°`) : null, ...acts);
  }

  // Positions everything from the data (and any drag in progress), creating and removing parts.
  layout() {
    const c = this.cur;
    const room = this.room;
    const ruler = this.rulerNow();
    const items = this.m.items(room.id).map((i) => this.view(i));
    const byId = new Map(items.map((i) => [i.id, i]));
    const fates = this.m.fates(room.id);
    const comments = this.m.comments(room.id);
    const hidden = new Set(room.layers.filter((l) => l.hidden).map((l) => l.id));
    const onTarget = new Map();
    for (const cm of comments) { if (!onTarget.has(cm.target)) onTarget.set(cm.target, []); onTarget.get(cm.target).push(cm); }
    const counts = new Map([...onTarget].map(([k, v]) => [k, v.filter((x) => !hidden.has(x.layer)).length]));
    const sel = c.sel;
    const keep = new Set();

    // Ruler (not in Unsorted)
    if (room.kind !== 'unsorted') {
      let part = c.parts.get('ruler');
      if (!part) { part = makeRuler(room); this.wireRuler(part); c.parts.set('ruler', part); this.layer.prepend(part.el); }
      part.update({ ruler, markers: room.markers, selected: sel?.type === 'ruler', selMarker: sel?.type === 'marker' ? sel.id : null, comments: counts });
      const lanes = Math.max(-1, ...items.filter((i) => i.kind === 'memo' && i.at != null).map((i) => i.lane || 0)) + 2;
      part.el.style.setProperty('--lanes', Math.max(3, lanes));
      keep.add('ruler');
    }

    const labelFor = (i) => (i.kind === 'lyrics' ? 'Lyrics' : 'Note');
    for (const item of items) {
      keep.add(item.id);
      let part = c.parts.get(item.id);
      const fate = fates.get(item.id)?.fate;
      const selected = sel?.type === 'item' && sel.id === item.id;
      const cms = onTarget.get(item.id) || [];
      if (item.kind === 'memo') {
        if (!part) { part = makeStrip(this.player || { peaks: async () => null }); this.wireStrip(part, item.id); c.parts.set(item.id, part); this.layer.append(part.el); }
        part.update({ item, frame: G.stripFrame(ruler, item), selected, fate, comments: cms, hiddenLayers: hidden, look: stripLook(room, item) });
      } else if (item.kind === 'picture') {
        if (!part) { part = makePicture(this.m); this.wirePicture(part, item.id); c.parts.set(item.id, part); this.layer.append(part.el); }
        part.update({ item, selected, fate, comments: cms, hiddenLayers: hidden });
      } else {
        if (!part) { part = makeBox(this.m); this.wireBox(part, item.id); c.parts.set(item.id, part); this.layer.append(part.el); }
        const pos = G.boxPlace(ruler, item, (id) => byId.get(id));
        part.update({ item, pos, selected, fate, comments: cms, hiddenLayers: hidden, time: this.m.anchorTime(item) ?? (item.anchor ? item.anchor.t : null), label: labelFor(item) });
        part.pos = pos;
      }
    }
    for (const [id, part] of c.parts) { if (!keep.has(id)) { part.el.remove(); c.parts.delete(id); } else if (id !== 'ruler') part.el.dataset.id = id; }
    requestAnimationFrame(() => this.drawLines(items, ruler, byId));
    this.rotate?.position();
    this.tick(this.player?.state);
  }

  // Anchor threads: from each hung box's pin to the moment it hangs on.
  drawLines(items, ruler, byId) {
    const c = this.cur;
    if (!c) return;
    const paths = [];
    for (const item of items) {
      if (!item.anchor || item.kind === 'memo' || item.kind === 'picture') continue;
      const part = c.parts.get(item.id);
      const at = G.anchorPlace(ruler, item, (id) => byId.get(id));
      if (!part || !at) continue;
      const h = part.el.offsetHeight || 60;
      const w = part.el.offsetWidth || 200;
      const pos = part.pos;
      // The pin sits at the box's bottom middle (or top middle when the box hangs below).
      const below = item.anchor.dy > 0;
      const pin = G.onLine({ x: pos.x, y: pos.y }, pos.angle, w / 2, below ? 0 : h);
      const sel = c.sel?.type === 'item' && c.sel.id === item.id;
      const line = document.createElementNS(NS, 'path');
      const mid = { x: (pin.x + at.point.x) / 2, y: (pin.y + at.point.y) / 2 };
      line.setAttribute('d', `M${pin.x},${pin.y} Q${mid.x},${pin.y} ${at.point.x},${at.point.y}`);
      line.setAttribute('class', `rp-thread${sel ? ' sel' : ''}${item.anchor.to === 'ruler' ? '' : ' to-rec'}`);
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', at.point.x); dot.setAttribute('cy', at.point.y); dot.setAttribute('r', 4.5);
      dot.setAttribute('class', `rp-knot${item.anchor.to === 'ruler' ? '' : ' to-rec'}`);
      paths.push(line, dot);
      part.pin.style.top = below ? '-13px' : '';
      part.pin.style.bottom = below ? 'auto' : '';
    }
    if (c.pinDrag) paths.push(c.pinDrag);
    paths.push(...drawNotes(this, ruler, byId));
    this.lines.replaceChildren(...paths);
    this.drawFields(items, ruler);
  }

  // The misty fields: one per item, centred on it, as large as the item and a little more, as
  // strong as its fate (in the song strongest, in the bin barely there), in its kind's colour.
  drawFields(items, ruler) {
    const c = this.cur;
    const fates = this.m.fates(c.id);
    const STRENGTH = { song: 1, feeding: 0.7, loose: 0.5, bin: 0.12 };
    const keep = new Set();
    c.fields ||= new Map();
    for (const item of items) {
      const part = c.parts.get(item.id);
      if (!part) continue;
      let origin; let angle; let w; let h;
      if (item.kind === 'memo') { const f = G.stripFrame(ruler, item); origin = f.origin; angle = f.angle; w = f.width; h = f.height; }
      else if (item.kind === 'picture') { origin = { x: item.x, y: item.y }; angle = item.angle || 0; w = part.el.offsetWidth; h = part.el.offsetHeight; }
      else { origin = part.pos; angle = part.pos.angle; w = part.el.offsetWidth; h = part.el.offsetHeight; }
      if (!origin || !w) continue;
      const mid = G.onLine(origin, angle, w / 2, h / 2);
      const r = Math.max(w, h) * 0.75 + 90;
      let node = c.fields.get(item.id);
      if (!node) { node = el('i', { class: `rp-field k-${item.kind}` }); c.fields.set(item.id, node); this.fieldLayer.append(node); }
      node.style.transform = `translate(${mid.x - r}px, ${mid.y - r}px)`;
      node.style.width = node.style.height = `${r * 2}px`;
      node.style.setProperty('--fs', STRENGTH[fates.get(item.id)?.fate || 'loose']);
      if (item.color) node.style.setProperty('--kc', item.color); else node.style.removeProperty('--kc');
      keep.add(item.id);
    }
    for (const [id, node] of c.fields) if (!keep.has(id)) { node.remove(); c.fields.delete(id); }
  }

  saveFolded() { this.storage.set('folded', [...this.folded]); }

  drawPanel() { this.drawPanels(); }

  // Redraws the docked panels (or only those named).
  drawPanels(only = null) {
    if (!this.cur) return;
    setFolds(this, () => this.drawPanels());
    this.panelHint = () => this.docks.draw(['comments']);
    this.docks.draw(only);
  }

  renderDockPanel(id) {
    const fn = { props: propertiesPanel, transform: transformPanel, look: appearancePanel, objects: objectsPanel, clayers: commentLayersPanel, comments: commentsListPanel }[id];
    return fn ? fn(this) : null;
  }

  // The Window menu, as in an editor: show or hide each panel, or reset them.
  windowButton() {
    const btn = el('button', { type: 'button', class: 'rp-tb rp-window', title: 'Window: show or hide panels', 'aria-label': 'Window menu', 'aria-haspopup': 'menu' }, icon('window'));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.winMenu) { this.winMenu.remove(); this.winMenu = null; return; }
      const close = () => { this.winMenu?.remove(); this.winMenu = null; document.removeEventListener('pointerdown', away, true); };
      const away = (ev) => { if (!this.winMenu?.contains(ev.target) && ev.target !== btn) close(); };
      this.winMenu = this.docks.windowMenu(close);
      const r = btn.getBoundingClientRect();
      this.winMenu.style.top = `${r.bottom + 6}px`; this.winMenu.style.right = `${Math.max(8, innerWidth - r.right)}px`;
      this.node.append(this.winMenu);
      document.addEventListener('pointerdown', away, true);
      if (!this.panelOpen) this.togglePanel();
    });
    return btn;
  }

  setCommentLook(v) { this.commentLook = v; this.storage.set('commentLook', v); this.layout(); this.drawPanels(['clayers']); }

  anchorLabel(c) { return anchorLabel(this, c); }
  commentHere() { return commentHere(this); }

  // Brings an item, or a comment, into view.
  reveal(id) {
    const part = this.cur?.parts.get(id);
    if (part) this.centreOn(part.el);
  }
  revealComment(id) {
    requestAnimationFrame(() => { const part = this.cur?.notes?.get(id); if (part) this.centreOn(part.el); });
  }
  centreOn(node) {
    const r = node.getBoundingClientRect();
    const s = this.stage.getBoundingClientRect();
    if (r.left > s.left + 40 && r.right < s.right - 40 && r.top > s.top + 40 && r.bottom < s.bottom - 40) return;
    this.canvas.x += (s.left + s.width / 2) - (r.left + r.width / 2);
    this.canvas.y += (s.top + s.height / 2) - (r.top + r.height / 2);
    this.canvas.apply();
  }

  // ---- Playback ----

  playSong() {
    const s = this.player?.state;
    if (s?.playing && s.mode === 'song' && s.roomId === this.cur.id) return this.player.pause();
    const from = s?.mode === 'song' && s.roomId === this.cur.id ? s.t : 0;
    this.player?.playSong(this.cur.id, from);
  }

  tick(s) {
    const c = this.cur;
    if (!c || !s) return;
    const room = this.room;
    if (!room) return;
    const ruler = this.rulerNow();
    const songMode = s.mode === 'song' && s.roomId === room.id;
    this.playBtn.replaceChildren(icon(songMode && s.playing ? 'pause' : 'play'));
    this.playBtn.classList.toggle('on', songMode && s.playing);
    this.timeEl.textContent = songMode || s.mode === 'rec' ? mmss(s.t) : '0:00';
    c.parts.get('ruler')?.playhead(songMode ? s.t : null, ruler);
    const nowT = songMode ? s.t : null;
    const items = this.m.items(room.id);
    // Words hung on the song light up from their moment until the next words on the same thing.
    const hung = items.filter((i) => i.anchor && i.kind !== 'memo' && i.kind !== 'picture').map((i) => ({ i, t: this.m.anchorTime(i), to: i.anchor.to, rt: i.anchor.t }));
    for (const item of items) {
      const part = c.parts.get(item.id);
      if (!part) continue;
      if (item.kind === 'memo') {
        const mine = s.mode === 'rec' && s.itemId === item.id;
        part.playing(mine && s.playing);
        c.fields?.get(item.id)?.classList.toggle('lit', (mine && s.playing) || (songMode && s.playing && item.at != null && s.t >= item.at && s.t <= item.at + (item.seconds || 0)));
        part.playhead(mine ? s.t : songMode && item.at != null ? s.t - item.at : null, item.seconds);
      } else if (part.glow) {
        const h = hung.find((x) => x.i.id === item.id);
        let on = false;
        if (h && songMode && h.t != null && s.playing) on = isNow(h.t, hung.filter((x) => x.t != null).map((x) => x.t), nowT);
        if (h && s.mode === 'rec' && s.itemId === h.to && s.playing) on = isNow(h.rt, hung.filter((x) => x.to === h.to).map((x) => x.rt), s.t);
        part.glow(on);
        c.fields?.get(item.id)?.classList.toggle('lit', on);
      }
    }
  }

  // ---- Selection and tools ----

  select(sel) {
    if (!this.cur) return;
    this.cur.sel = sel;
    if (sel?.type !== 'item' || sel.id !== this.cur.wordSel?.id) this.cur.wordSel = null;
    this.rotate?.follow(sel);
    this.layout();
    this.drawPanels();
    this.drawOptions();
  }

  setTool(tool) {
    if (!this.cur) return;
    this.cur.tool = tool;
    for (const [k, b] of Object.entries(this.tools)) b.classList.toggle('on', k === tool);
    this.stage.classList.toggle('tool-hand', tool === 'hand');
    this.stage.classList.toggle('tool-comment', tool === 'comment');
    if (tool === 'rotate') this.rotate.openFor(this.cur.sel?.type === 'item' ? this.cur.sel.id : 'ruler');
    else this.rotate.close();
  }

  togglePanel() {
    this.panelOpen = !this.panelOpen;
    if (!this.phone) this.storage.set('panel', this.panelOpen);
    this.node.classList.toggle('no-panel', !this.panelOpen);
  }

  fit() {
    const c = this.cur;
    if (!c) return;
    const room = this.room;
    let box = null;
    const grow = (x, y) => { box = box ? { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y) } : { left: x, top: y, right: x, bottom: y }; };
    if (room.kind !== 'unsorted') {
      const r = room.ruler;
      for (const t of [0, r.seconds]) for (const a of [-140, G.laneOffset(3)]) { const p = G.rulerPoint(r, t, a); grow(p.x, p.y); }
    }
    for (const i of this.m.items(room.id)) {
      const part = c.parts.get(i.id);
      const pos = i.kind === 'memo' ? G.stripFrame(room.ruler, i).origin : part?.pos || { x: i.x, y: i.y };
      grow(pos.x, pos.y); grow(pos.x + (part?.el.offsetWidth || 240), pos.y + (part?.el.offsetHeight || 120));
    }
    this.canvas.fit(box || { left: 0, top: 0, right: 900, bottom: 600 });
  }

  // The middle of what's on screen, in canvas units.
  centre(dx = 0, dy = 0) {
    const r = this.stage.getBoundingClientRect();
    const p = this.canvas.toCanvas(r.left + r.width / 2, r.top + r.height / 2);
    return { x: Math.round(p.x + dx), y: Math.round(p.y + dy) };
  }

  key(e) {
    if (!this.cur || document.querySelector('dialog[open]')) return;
    const typing = e.target.matches?.('input, textarea, select, [contenteditable]');
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) this.m.redo(this.cur.id); else this.m.undo(this.cur.id); return; }
    if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); this.m.redo(this.cur.id); return; }
    if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) { this.spaceDown = true; const up = (ev) => { if (ev.key === ' ') { document.removeEventListener('keyup', up); this.spaceDown = false; if (!this.canvas.panned) this.playSong(); } }; this.canvas.panned = false; document.addEventListener('keyup', up); } return; }
    const k = e.key.toLowerCase();
    if (k === 'v') this.setTool('select');
    else if (k === 'h') this.setTool('hand');
    else if (k === 'r') this.setTool(this.cur.tool === 'rotate' ? 'select' : 'rotate');
    else if (k === 'c' && !mod) this.setTool(this.cur.tool === 'comment' ? 'select' : 'comment');
    else if (k === 'p') this.togglePanel();
    else if (k === '0') this.fit();
    else if (k === '+' || k === '=') this.canvas.zoomBy(1.25);
    else if (k === '-') this.canvas.zoomBy(1 / 1.25);
    else if (e.key === 'Escape') { if (this.cur.tool !== 'select') this.setTool('select'); else if (this.cur.sel) this.select(null); else this.close(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && this.cur.sel) { e.preventDefault(); this.removeSelected(); }
    else return;
    e.preventDefault();
  }

  removeSelected() {
    const s = this.cur.sel;
    if (!s) return;
    if (s.type === 'item') {
      const item = this.m.item(s.id);
      // Boxes hung on it keep their place on screen if they must be let go.
      const places = {};
      for (const [id, part] of this.cur.parts) if (part.pos) places[id] = { x: Math.round(part.pos.x), y: Math.round(part.pos.y) };
      this.m.removeItem(s.id, places);
      this.toast(`${this.m.KINDS[item?.kind]?.label || 'Item'} deleted. Ctrl+Z brings it back.`);
    } else if (s.type === 'marker') this.m.removeMarker(this.cur.id, s.id);
    else if (s.type === 'comment') { this.m.removeComment(s.id); this.toast('Comment deleted. Ctrl+Z brings it back.'); }
    this.select(null);
  }

  // ---- Wiring the ruler ----

  wireRuler(part) {
    const c = () => this.cur;
    part.track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.cur.tool === 'hand' || this.spaceDown) return;
      const r0 = { ...this.room.ruler };
      drag(this.canvas, e, {
        onMove: (p, { dx, dy }) => { c().draft.set('ruler', { x: r0.x + dx, y: r0.y + dy }); this.layout(); },
        onEnd: (p, { moved, cancelled }) => {
          const d = c().draft.get('ruler');
          c().draft.delete('ruler');
          if (moved && d && !cancelled) this.m.updateRoom(c().id, { ruler: { x: Math.round(d.x), y: Math.round(d.y) } });
          else if (!moved) { this.select({ type: 'ruler' }); this.player?.cueSong(c().id, Math.max(0, Math.min(r0.seconds, G.rulerTime(r0, p).t))); }
          this.layout();
        },
      });
    });
    part.track.addEventListener('dblclick', (e) => {
      const p = this.canvas.toCanvas(e.clientX, e.clientY);
      const t = Math.round(G.rulerTime(this.room.ruler, p).t);
      const m = this.m.addMarker(this.cur.id, t, this.nextSectionName(t));
      if (m) this.select({ type: 'marker', id: m.id });
    });
    part.end.addEventListener('pointerdown', (e) => {
      const r0 = { ...this.room.ruler };
      drag(this.canvas, e, {
        onMove: (p) => { c().draft.set('ruler', { seconds: Math.max(10, Math.round(G.rulerTime(r0, p).t)) }); this.layout(); },
        onEnd: (p, { moved }) => { const d = c().draft.get('ruler'); c().draft.delete('ruler'); if (moved && d) this.m.updateRoom(c().id, { ruler: { seconds: d.seconds } }); this.layout(); },
      });
    });
    part.marks.addEventListener('pointerdown', (e) => {
      const flag = e.target.closest('.rp-mark');
      if (!flag || e.button !== 0) return;
      const id = flag.dataset.marker;
      const r0 = this.room.ruler;
      drag(this.canvas, e, {
        onMove: (p) => { const t = Math.max(0, Math.min(r0.seconds, G.rulerTime(r0, p).t)); flag.style.left = `${t * r0.pps}px`; flag.querySelector('small').textContent = mmss(t); flag.dataset.t = t; },
        onEnd: (p, { moved }) => {
          if (moved && flag.dataset.t) this.m.updateMarker(c().id, id, { t: Math.round(Number(flag.dataset.t) * 4) / 4 });
          this.select({ type: 'marker', id });
        },
      });
    });
  }

  nextSectionName(t) {
    const room = this.room;
    const method = this.m.method(room.method);
    const used = room.markers.map((m) => m.name);
    const options = method?.suggest || ['Verse', 'Chorus', 'Bridge'];
    const prev = this.m.sectionAt(room, t)?.name;
    if (prev === 'Verse') return 'Chorus';
    if (prev === 'Chorus') return used.includes('Bridge') ? 'Verse' : 'Bridge';
    return options.find((o) => !used.includes(o)) || 'Section';
  }

  // ---- Wiring a recording strip ----

  wireStrip(part, id) {
    const c = () => this.cur;
    part.play.addEventListener('click', () => {
      const s = this.player?.state;
      if (s?.playing && s.mode === 'rec' && s.itemId === id) this.player.pause();
      else this.player?.playRecording(id, s?.mode === 'rec' && s.itemId === id ? s.t : 0);
    });
    part.takes.addEventListener('click', () => {
      const item = this.m.item(id);
      const i = item.takes.findIndex((t) => t.id === item.active);
      const next = item.takes[(i + 1) % item.takes.length];
      if (next) { this.m.chooseTake(id, next.id); this.toast(`${next.name} in use`); }
    });
    part.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.cur.tool === 'hand' || this.spaceDown) return;
      if (this.cur.tool === 'rotate') { this.rotate.openFor(id); this.select({ type: 'item', id }); return; }
      const item = this.m.item(id);
      const ruler = this.room.ruler;
      const f0 = G.stripFrame(ruler, item);
      drag(this.canvas, e, {
        onStart: () => part.el.classList.add('dragging'),
        onMove: (p, { dx, dy, e: ev }) => {
          const origin = { x: f0.origin.x + dx, y: f0.origin.y + dy };
          // Shift keeps a strip off the ruler; otherwise it snaps into a lane when it's near one.
          const land = ev.shiftKey ? { at: null, x: origin.x, y: origin.y, angle: f0.angle } : G.stripDrop(ruler, origin, f0.angle, f0.angle);
          if (land.at == null && f0.onRuler && !ev.shiftKey) land.angle = f0.angle;
          c().draft.set(id, land.at != null ? { at: land.at, lane: land.lane } : { at: null, x: land.x, y: land.y, angle: land.angle });
          this.layout();
        },
        onEnd: (p, { moved, cancelled }) => {
          part.el.classList.remove('dragging');
          const d = c().draft.get(id);
          c().draft.delete(id);
          if (moved && d && !cancelled) this.m.updateItem(id, d.at != null ? { at: d.at, lane: d.lane } : { at: null, x: Math.round(d.x), y: Math.round(d.y), angle: d.angle });
          else if (!moved) {
            this.select({ type: 'item', id });
            // A click on the strip moves this recording's playhead there.
            const q = G.project(f0.origin, f0.angle, p);
            const t = Math.max(0, Math.min(item.seconds || 0, q.along / f0.pps));
            this.cur.recT = { id, t };
            this.player?.cueRecording(id, t);
          }
          this.layout();
        },
      });
    });
  }

  // ---- Wiring a text or lyric box ----

  wireBox(part, id) {
    const c = () => this.cur;
    part.vers.addEventListener('click', (e) => {
      const b = e.target.closest('[data-version]');
      if (b) this.m.chooseVersion(id, b.dataset.version);
    });
    part.el.addEventListener('dblclick', (e) => { if (!e.target.closest('.rp-pin, .rp-vers')) this.editInline(part, id); });
    part.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || part.editing || this.cur.tool === 'hand' || this.spaceDown) return;
      if (this.cur.tool === 'rotate') { this.rotate.openFor(id); this.select({ type: 'item', id }); return; }
      const item = this.m.item(id);
      const ruler = this.room.ruler;
      const recs = new Map(this.m.items(this.cur.id).map((i) => [i.id, i]));
      const at = G.anchorPlace(ruler, item, (x) => recs.get(x));
      const start = part.pos;
      drag(this.canvas, e, {
        onMove: (p, { dx, dy }) => {
          const to = { x: start.x + dx, y: start.y + dy };
          c().draft.set(id, at ? { anchor: { ...item.anchor, ...G.offsetFor(at, to) } } : { x: to.x, y: to.y });
          this.layout();
        },
        onEnd: (p, { moved, cancelled }) => {
          const d = c().draft.get(id);
          c().draft.delete(id);
          if (moved && d && !cancelled) {
            if (d.anchor) this.m.setAnchor(id, d.anchor);
            else this.m.updateItem(id, { x: Math.round(d.x), y: Math.round(d.y) });
          } else if (!moved) this.select({ type: 'item', id });
          this.layout();
        },
      });
    });
    // The pin: drag it onto the ruler or a recording to hang the box there; into empty space to let go.
    part.pin.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const item = this.m.item(id);
      const ruler = this.room.ruler;
      const recs = this.m.items(this.cur.id).filter((i) => i.kind === 'memo' && !i.binned);
      const line = document.createElementNS(NS, 'path');
      line.setAttribute('class', 'rp-thread live');
      const from = () => { const r = part.pin.getBoundingClientRect(); return this.canvas.toCanvas(r.left + r.width / 2, r.top + r.height / 2); };
      const p0 = from();
      drag(this.canvas, e, {
        slop: 2,
        onStart: () => { c().pinDrag = line; this.stage.classList.add('pinning'); },
        onMove: (p) => {
          const target = G.anchorTarget(ruler, recs, p, 36 / this.canvas.z);
          line.setAttribute('d', `M${p0.x},${p0.y} L${p.x},${p.y}`);
          line.classList.toggle('ok', !!target);
          this.hoverTarget(target);
          this.lines.append(line);
        },
        onEnd: (p, { moved }) => {
          c().pinDrag = null;
          this.stage.classList.remove('pinning');
          this.hoverTarget(null);
          if (!moved) { this.select({ type: 'item', id }); this.layout(); return; }
          const target = G.anchorTarget(ruler, recs, p, 36 / this.canvas.z);
          const box = part.pos;
          if (target) {
            const recById = new Map(recs.map((r) => [r.id, r]));
            const atNew = G.anchorPlace(ruler, { anchor: { ...target, dx: 0, dy: 0 } }, (x) => recById.get(x));
            const off = G.offsetFor(atNew, { x: box.x, y: box.y });
            this.m.setAnchor(id, { ...target, ...off });
            this.toast(target.to === 'ruler' ? `Anchored to the song at ${mmss(target.t)}` : `Anchored to "${this.m.headline(recById.get(target.to), 30)}" at ${mmss(target.t)}`);
          } else if (item.anchor) {
            this.m.setAnchor(id, null);
            this.m.updateItem(id, { x: Math.round(box.x), y: Math.round(box.y), angle: Math.round(box.angle * 10) / 10 });
            this.toast('Let go: these words are free on the canvas.');
          }
          this.select({ type: 'item', id });
        },
      });
    });
  }

  hoverTarget(target) {
    for (const [id, part] of this.cur.parts) part.el.classList.toggle('target', !!target && (target.to === id || (target.to === 'ruler' && id === 'ruler')));
  }

  // Writing straight into a box on the canvas.
  editInline(part, id) {
    const item = this.m.item(id);
    if (!item || part.editing) return;
    part.editing = true;
    this.select({ type: 'item', id });
    const vid = item.active;
    const ta = el('textarea', { class: 'rp-inline', spellcheck: 'true', 'aria-label': 'Write' });
    ta.value = item.text || '';
    part.body.replaceChildren(ta);
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; };
    ta.addEventListener('input', () => { grow(); this.m.setVersionText(id, vid, ta.value, { quiet: true }); });
    ta.addEventListener('pointerdown', (e) => e.stopPropagation());
    const remember = () => { this.cur.wordSel = ta.selectionEnd > ta.selectionStart ? { id, version: vid, start: ta.selectionStart, end: ta.selectionEnd } : null; this.panelHint?.(); };
    for (const ev of ['select', 'keyup', 'mouseup']) ta.addEventListener(ev, remember);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') ta.blur(); e.stopPropagation(); });
    ta.addEventListener('blur', () => { part.editing = false; this.m.setVersionText(id, vid, ta.value); this.layout(); });
    requestAnimationFrame(() => { grow(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); });
  }

  // ---- Wiring a picture ----

  wirePicture(part, id) {
    const c = () => this.cur;
    part.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.cur.tool === 'hand' || this.spaceDown) return;
      if (this.cur.tool === 'rotate') { this.rotate.openFor(id); this.select({ type: 'item', id }); return; }
      const item = this.m.item(id);
      drag(this.canvas, e, {
        onMove: (p, { dx, dy }) => { c().draft.set(id, { x: item.x + dx, y: item.y + dy }); this.layout(); },
        onEnd: (p, { moved }) => { const d = c().draft.get(id); c().draft.delete(id); if (moved && d) this.m.updateItem(id, { x: Math.round(d.x), y: Math.round(d.y) }); else this.select({ type: 'item', id }); this.layout(); },
      });
    });
    part.size.addEventListener('pointerdown', (e) => {
      const item = this.m.item(id);
      const w0 = item.w || 220;
      drag(this.canvas, e, {
        onMove: (p, { dx, dy }) => { const v = G.unrotate({ x: dx, y: dy }, item.angle || 0); c().draft.set(id, { w: Math.max(80, Math.min(1200, w0 + v.x)) }); this.layout(); },
        onEnd: (p, { moved }) => { const d = c().draft.get(id); c().draft.delete(id); if (moved && d) this.m.updateItem(id, { w: Math.round(d.w) }); this.layout(); },
      });
    });
  }

  // ---- Adding material ----

  // A new recording lands on the ruler at the playhead, in the first lane free there.
  freeLane(at, seconds) {
    const strips = this.m.items(this.cur.id).filter((i) => i.kind === 'memo' && i.at != null && !i.binned);
    for (let lane = 0; lane < G.LANES; lane++) {
      if (!strips.some((s) => s.lane === lane && s.at < at + seconds && s.at + Math.max(s.seconds || 0, 3) > at)) return lane;
    }
    return 0;
  }

  async record(intoId = null) {
    const rec = this.use('recorder');
    if (!rec) return this.addAudio();
    const roomId = this.cur.id;
    const take = await rec.record();
    if (!take || !this.cur) return;
    if (intoId) { await this.m.addTake(intoId, take.blob, { seconds: take.seconds }); this.toast('New take stacked on the strip.'); return; }
    const room = this.room;
    if (room.kind === 'unsorted') {
      const item = await this.m.addItem(roomId, { kind: 'memo', seconds: take.seconds, ...this.centre(-120, 0) }, take.blob);
      this.select({ type: 'item', id: item.id });
      return;
    }
    const s = this.player?.state;
    const at = Math.max(0, Math.round((s?.mode === 'song' && s.roomId === roomId ? s.t : 0) * 4) / 4);
    const item = await this.m.addItem(roomId, { kind: 'memo', seconds: take.seconds, at, lane: this.freeLane(at, take.seconds) }, take.blob);
    this.select({ type: 'item', id: item.id });
  }

  async addText(kind) {
    const sel = this.cur.sel;
    const fields = { kind, text: '', ...this.centre(-120, -60) };
    // With a recording selected, new lyrics hang on it at its playhead.
    const strip = sel?.type === 'item' && this.m.item(sel.id)?.kind === 'memo' ? this.m.item(sel.id) : null;
    if (strip && kind === 'lyrics') {
      const t = this.cur.recT?.id === strip.id ? this.cur.recT.t : 0;
      fields.anchor = { to: strip.id, t: Math.round(t * 100) / 100, dx: -40, dy: -120 };
    }
    const item = await this.m.addItem(this.cur.id, fields);
    this.select({ type: 'item', id: item.id });
    requestAnimationFrame(() => { const part = this.cur?.parts.get(item.id); if (part) this.editInline(part, item.id); });
  }

  async addPicture(file = null) {
    const f = file || await ui.filePicker('image/*').pick();
    if (!f || !this.cur) return;
    const item = await this.m.addItem(this.cur.id, { kind: 'picture', text: '', ...this.centre(-110, -80) }, await shrink(f));
    this.select({ type: 'item', id: item.id });
  }

  async addAudio(file = null, intoId = null) {
    const f = file || await ui.filePicker('audio/*').pick();
    if (!f || !this.cur) return;
    if (f.size > 60_000_000) return this.toast('That file is too big (over 60 MB).');
    const seconds = await audioDuration(f);
    if (intoId) { await this.m.addTake(intoId, f, { seconds, name: f.name.replace(/\.[a-z0-9]+$/i, '') }); return; }
    const room = this.room;
    const at = room.kind === 'unsorted' ? null : 0;
    const fields = { kind: 'memo', text: f.name.replace(/\.[a-z0-9]+$/i, ''), seconds, takeName: 'Take 1', ...(at == null ? this.centre(-120, 0) : { at, lane: this.freeLane(0, seconds || 3) }) };
    const item = await this.m.addItem(this.cur.id, fields, f);
    this.select({ type: 'item', id: item.id });
  }

  async dropFiles(e) {
    e.preventDefault();
    for (const f of e.dataTransfer?.files || []) {
      if (f.type.startsWith('image/')) await this.addPicture(f);
      else if (f.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|webm|flac)$/i.test(f.name)) await this.addAudio(f);
    }
  }
}

// Whether time `now` falls in the stretch that starts at `t` and runs to the next of `all`
// (or 6 seconds when nothing follows).
function isNow(t, all, now) {
  if (now == null || now < t) return false;
  const next = all.filter((x) => x > t + 1e-6).sort((a, b) => a - b)[0];
  return now < (next ?? t + 6);
}
