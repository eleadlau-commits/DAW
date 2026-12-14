// The workbench: the room's panels, arranged as in a desktop editor.
//
// Panels live in tab groups. A group sits in the dock on the right (groups stack), in the dock
// along the bottom (groups side by side), or floats over the canvas as a small window you move
// and resize. Drag a tab to another group's tabs to join it, to a dock to give it a group of its
// own there, or anywhere else to float it; drag a floating window's title bar onto a dock to dock
// it. Workspaces are saved layouts (Essentials, Write, Arrange, Review), switched from the Window
// menu; changes to a workspace are remembered until it is reset.
//
// new Workbench({ panels: [{ id, title, icon }], presets: { [ws]: { label, layout } }, render(id), state, save, host })
//   .right .bottom .floats   the three places, to put in the page
//   .draw(only)              redraws the visible panels (keeping focus, caret and scroll)
//   .windowMenu(close)       the Window menu
//   .show(id) .isShown(id) .isOpen(id)
// onShow(id, on) is called when something asks for a panel; onBuild() after every rebuild (a tab, a fold, a workspace changed what is open).
// layout: { right: { w, groups: [G], iconic }, bottom: { h, groups: [G] }, float: [G & { x, y, w, h }] }
// G: { id, panels: [panelId], active }

import { ui } from 'folio';
import { icon } from './icons.js';

const { el } = ui;
const clone = (x) => JSON.parse(JSON.stringify(x));
let gid = 0;
const newGroup = (panels, extra = {}) => ({ id: `g${Date.now().toString(36)}${(gid++).toString(36)}`, panels, active: panels[0], ...extra });

export class Workbench {
  constructor({ panels, presets, render, state = {}, save = () => {}, host, phone = false, onBuild = () => {}, onShow = () => {} }) {
    this.onBuild = onBuild;
    this.onShow = onShow;
    this.panels = new Map(panels.map((p) => [p.id, p]));
    this.presets = presets;
    this.render = render;
    this.persist = save;
    this.host = host;
    this.phone = phone;
    this.ws = presets[state.ws] ? state.ws : Object.keys(presets)[0];
    this.layouts = {};
    for (const [k, v] of Object.entries(state.layouts || {})) if (presets[k]) this.layouts[k] = this.mend(v);
    this.right = el('div', { class: 'wb-right', 'aria-label': 'Panels' });
    this.bottom = el('div', { class: 'wb-bottom', 'aria-label': 'Bottom panels' });
    this.floats = el('div', { class: 'wb-floats' });
    this.bodies = new Map();
    this.build();
  }

  get layout() {
    if (!this.layouts[this.ws]) this.layouts[this.ws] = this.mend(this.preset(this.ws));
    return this.layouts[this.ws];
  }

  preset(ws) {
    const L = clone(this.presets[ws].layout);
    const g = (panels) => newGroup(panels);
    return { right: { w: L.right?.w || 300, iconic: false, groups: (L.right?.groups || []).map(g) }, bottom: { h: L.bottom?.h || 190, groups: (L.bottom?.groups || []).map(g) }, float: [] };
  }

  // Drops unknown panels and empty groups; every panel shows at most once.
  mend(L) {
    const seen = new Set();
    const fix = (gs = []) => gs.map((G) => {
      const panels = (G.panels || []).filter((p) => this.panels.has(p) && !seen.has(p) && seen.add(p));
      return panels.length ? { ...G, id: G.id || newGroup([]).id, panels, active: panels.includes(G.active) ? G.active : panels[0] } : null;
    }).filter(Boolean);
    return { right: { w: L.right?.w || 300, iconic: !!L.right?.iconic, groups: fix(L.right?.groups) }, bottom: { h: L.bottom?.h || 190, groups: fix(L.bottom?.groups) }, float: fix(L.float) };
  }

  save() { this.persist({ ws: this.ws, layouts: this.layouts }); }
  changed() { this.save(); this.build(); this.draw(); }

  // ---- Building ----

  build() {
    this.bodies.clear();
    const L = this.layout;
    let right = L.right.groups; let bottom = L.bottom.groups; let floats = L.float;
    // On a phone everything shares one sheet.
    if (this.phone) { right = [...right, ...bottom, ...floats]; bottom = []; floats = []; }
    this.right.classList.toggle('iconic', L.right.iconic && !this.phone);
    this.right.classList.toggle('empty', !right.length);
    this.right.style.setProperty('--wb-w', `${L.right.w}px`);
    // The rail also folds from its own left edge: double-click the edge, or
    // drag it narrow, to fold the panels to icons; double-click or drag it out to open them again.
    // Folded, each icon opens only its own panel, beside the rail.
    const grip = el('div', { class: 'wb-grip v', title: L.right.iconic ? 'Drag out or double-click to open the panels' : 'Drag to resize · drag narrow or double-click to fold to icons' });
    grip.addEventListener('dblclick', () => this.fold(!L.right.iconic));
    let pull = 0; let raw = null;
    grip.addEventListener('pointerdown', () => { pull = 0; raw = null; }); // each drag starts fresh
    this.resizer(grip, (dx) => {
      if (L.right.iconic) { pull -= dx; if (pull > 60) { pull = 0; this.fold(false); } return; }
      raw = (raw ?? L.right.w) - dx; // where the edge really is, past the narrowest width
      if (raw < 170) { raw = null; this.fold(true); return; }
      L.right.w = Math.max(240, Math.min(560, raw));
      this.right.style.setProperty('--wb-w', `${L.right.w}px`);
    });
    // An arrow at the top of the rail folds the panels to icons, or opens them again.
    const arrow = el('button', { type: 'button', class: `wb-fold${L.right.iconic ? ' out' : ''}`, title: L.right.iconic ? 'Open the panels' : 'Fold the panels to icons',
      'aria-label': L.right.iconic ? 'Open the panels' : 'Fold the panels to icons', onclick: () => this.fold(!L.right.iconic) }, el('i'));
    if (L.right.iconic && !this.phone) {
      this.right.replaceChildren(grip, el('div', { class: 'wb-icons wb-foldrow' }, arrow),
        ...right.map((G) => el('div', { class: 'wb-icons' }, G.panels.map((id) => el('button', { type: 'button', class: `wb-icon${this.fly === id ? ' on' : ''}`, 'data-panel': id,
          title: this.panels.get(id).title, 'aria-label': this.panels.get(id).title, 'aria-expanded': String(this.fly === id),
          onclick: (e) => this.openFly(this.fly === id ? null : id, e.currentTarget) }, icon(this.panels.get(id).icon))))),
        ...[this.flyNode()].filter(Boolean)); // no flyout open: nothing (replaceChildren would write "null")
    } else {
      this.fly = null;
      this.right.replaceChildren(grip, el('div', { class: 'wb-bar' }, el('span', { class: 'wb-ws' }, this.presets[this.ws].label), this.phone ? null : arrow),
        el('div', { class: 'wb-stack' }, right.map((G) => this.group(G, 'right'))));
    }
    this.bottom.classList.toggle('empty', !bottom.length);
    this.bottom.style.setProperty('--wb-h', `${L.bottom.h}px`);
    const hgrip = el('div', { class: 'wb-grip h', title: 'Drag to resize' });
    this.resizer(hgrip, (dx, dy) => { L.bottom.h = Math.max(110, Math.min(Math.round(innerHeight * 0.6), L.bottom.h - dy)); this.bottom.style.setProperty('--wb-h', `${L.bottom.h}px`); });
    this.bottom.replaceChildren(hgrip, ...bottom.map((G) => this.group(G, 'bottom')));
    this.floats.replaceChildren(...floats.map((G) => this.group(G, 'float')));
    this.onBuild();
  }

  // Folds the right-hand panels to a rail of icons, or opens them again.
  fold(on) {
    this.layout.right.iconic = !!on;
    this.fly = null;
    this.changed();
  }

  // Folded: one panel at a time opens beside the rail, just that panel.
  openFly(id, from = null) {
    this.fly = id;
    this.flyTop = from ? Math.max(0, from.offsetTop - 4) : 0;
    this.build(); this.draw();
  }

  flyNode() {
    const id = this.fly;
    if (!id || !this.panels.get(id)) return null;
    const p = this.panels.get(id);
    const body = el('div', { class: 'wb-body', 'data-panel': id });
    this.bodies.set(id, body);
    const node = el('section', { class: 'wb-fly', role: 'dialog', 'aria-label': p.title, style: `--fly-top:${this.flyTop || 0}px` },
      el('header', { class: 'wb-flyhead' }, icon(p.icon), el('b', {}, p.title),
        el('button', { type: 'button', class: 'wb-flyx', title: 'Close', 'aria-label': `Close ${p.title}`, onclick: () => this.openFly(null) }, el('i'))),
      body);
    if (!this.flyWired) {
      this.flyWired = true;
      // A click elsewhere, or Esc, puts it away.
      document.addEventListener('pointerdown', (e) => { if (this.fly && !e.target.closest('.wb-fly, .wb-icon, dialog, .dk-menu')) this.openFly(null); }, true);
      document.addEventListener('keydown', (e) => { if (this.fly && e.key === 'Escape') { e.stopPropagation(); this.openFly(null); } }, true);
    }
    return node;
  }

  group(G, where) {
    const tabs = G.panels.map((id) => {
      const p = this.panels.get(id);
      const tab = el('button', { type: 'button', role: 'tab', class: `wb-tab${id === G.active ? ' on' : ''}`, 'aria-selected': String(id === G.active), 'data-panel': id, title: `${p.title}: drag to move it` },
        icon(p.icon), el('span', {}, p.title),
        el('i', { class: 'wb-tx', title: `Close ${p.title}`, role: 'button', 'aria-label': `Close ${p.title}` }));
      tab.addEventListener('pointerdown', (e) => this.dragTab(e, G, id, tab));
      // On a phone tabs aren't dragged: a tap picks the tab, or closes it on its close mark.
      tab.addEventListener('click', (e) => { if (!this.phone) return; if (e.target.closest('.wb-tx')) this.removePanel(G, id); else G.active = id; this.changed(); });
      // Middle-click closes a tab, as in a browser.
      tab.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); this.removePanel(G, id); this.changed(); } });
      return tab;
    });
    const body = el('div', { class: 'wb-body', 'data-panel': G.active });
    this.bodies.set(G.active, body);
    const head = el('header', { class: 'wb-head' }, el('div', { class: 'wb-tabs', role: 'tablist' }, tabs));
    const node = el('section', { class: `wb-group in-${where}`, 'data-group': G.id }, head, body);
    if (where === 'float') {
      node.style.left = `${G.x}px`; node.style.top = `${G.y}px`; node.style.width = `${G.w}px`; node.style.height = `${G.h}px`;
      head.append(el('button', { type: 'button', class: 'wb-dockit', title: 'Dock it on the right', 'aria-label': 'Dock it on the right',
        onclick: () => { this.take(G); this.layout.right.groups.push(G); this.changed(); } }, icon('panel')));
      head.addEventListener('pointerdown', (e) => { if (!e.target.closest('.wb-tab, button')) this.dragFloat(e, G, node); });
      const size = el('i', { class: 'wb-size', title: 'Drag to resize' });
      this.resizer(size, (dx, dy) => { G.w = Math.max(220, G.w + dx); G.h = Math.max(140, G.h + dy); node.style.width = `${G.w}px`; node.style.height = `${G.h}px`; });
      node.append(size);
    }
    return node;
  }

  resizer(handle, onMove) {
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      handle.setPointerCapture(e.pointerId);
      let last = { x: e.clientX, y: e.clientY };
      const mv = (ev) => { onMove(ev.clientX - last.x, ev.clientY - last.y); last = { x: ev.clientX, y: ev.clientY }; };
      const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); this.save(); };
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
    });
  }

  // ---- Moving panels ----

  // Takes a group out of wherever it is.
  take(G) {
    const L = this.layout;
    L.right.groups = L.right.groups.filter((x) => x !== G);
    L.bottom.groups = L.bottom.groups.filter((x) => x !== G);
    L.float = L.float.filter((x) => x !== G);
  }

  removePanel(G, id) {
    G.panels = G.panels.filter((p) => p !== id);
    if (G.active === id) G.active = G.panels[0];
    if (!G.panels.length) this.take(G);
  }

  // Where a drop at a screen point would go.
  dropAt(x, y, exceptGroup = null) {
    for (const n of document.elementsFromPoint(x, y)) {
      const head = n.closest?.('.wb-head');
      if (head) {
        const gnode = head.closest('.wb-group');
        const G = this.findGroup(gnode?.dataset.group);
        if (G && G !== exceptGroup) return { kind: 'join', G, node: head };
      }
    }
    const room = this.host.getBoundingClientRect();
    const r = this.right.getBoundingClientRect();
    const b = this.bottom.getBoundingClientRect();
    const nearRight = (r.width > 0 && x >= r.left - 10 && x <= r.right) || (x >= room.right - 70);
    if (nearRight && !this.layout.right.iconic) {
      const groups = [...this.right.querySelectorAll('.wb-group')];
      const index = groups.filter((g) => g.getBoundingClientRect().top + g.getBoundingClientRect().height / 2 < y).length;
      return { kind: 'right', index, node: this.right };
    }
    const stageBottom = b.height > 0 ? b.top : room.bottom;
    if (y >= stageBottom - 60 && y <= room.bottom && x < (r.width ? r.left : room.right)) {
      const groups = [...this.bottom.querySelectorAll('.wb-group')];
      const index = groups.filter((g) => g.getBoundingClientRect().left + g.getBoundingClientRect().width / 2 < x).length;
      return { kind: 'bottom', index, node: this.bottom };
    }
    return { kind: 'float' };
  }

  findGroup(id) {
    const L = this.layout;
    return [...L.right.groups, ...L.bottom.groups, ...L.float].find((G) => G.id === id) || null;
  }

  hint(drop) {
    for (const n of this.host.querySelectorAll('.wb-drop')) n.classList.remove('wb-drop');
    this.host.classList.toggle('wb-dropping-right', drop?.kind === 'right');
    this.host.classList.toggle('wb-dropping-bottom', drop?.kind === 'bottom');
    if (drop?.node && drop.kind === 'join') drop.node.classList.add('wb-drop');
  }

  dragTab(e, G, id, tab) {
    if (e.button !== 0 || this.phone) return;
    if (e.target.closest('.wb-tx')) { e.preventDefault(); e.stopPropagation(); this.removePanel(G, id); this.changed(); return; }
    e.preventDefault();
    tab.setPointerCapture(e.pointerId);
    const sx = e.clientX; const sy = e.clientY;
    let ghost = null; let drop = null;
    const mv = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      if (!ghost) { ghost = el('div', { class: 'wb-ghost' }, icon(this.panels.get(id).icon), this.panels.get(id).title); this.host.append(ghost); }
      ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 10}px)`;
      drop = this.dropAt(ev.clientX, ev.clientY, G.panels.length === 1 ? G : null);
      this.hint(drop);
    };
    const up = (ev) => {
      tab.removeEventListener('pointermove', mv); tab.removeEventListener('pointerup', up); tab.removeEventListener('pointercancel', up);
      this.hint(null);
      if (!ghost) { G.active = id; this.changed(); return; }
      ghost.remove();
      if (ev.type === 'pointercancel' || !drop) return;
      this.place(id, G, drop, ev.clientX, ev.clientY);
    };
    tab.addEventListener('pointermove', mv); tab.addEventListener('pointerup', up); tab.addEventListener('pointercancel', up);
  }

  place(id, from, drop, x, y) {
    const L = this.layout;
    if (drop.kind === 'join' && drop.G === from) { from.active = id; this.changed(); return; }
    this.removePanel(from, id);
    if (drop.kind === 'join') { drop.G.panels.push(id); drop.G.active = id; }
    else if (drop.kind === 'right') L.right.groups.splice(Math.min(drop.index, L.right.groups.length), 0, newGroup([id]));
    else if (drop.kind === 'bottom') L.bottom.groups.splice(Math.min(drop.index, L.bottom.groups.length), 0, newGroup([id]));
    else L.float.push(this.floatAt(newGroup([id]), x, y));
    this.changed();
  }

  floatAt(G, x, y) {
    const r = this.host.getBoundingClientRect();
    const w = 300; const h = 360;
    return Object.assign(G, { x: Math.round(Math.max(8, Math.min(r.width - w - 8, x - r.left - 40))), y: Math.round(Math.max(8, Math.min(r.height - h - 8, y - r.top - 14))), w, h });
  }

  dragFloat(e, G, node) {
    if (e.button !== 0) return;
    e.preventDefault();
    const head = e.currentTarget;
    head.setPointerCapture(e.pointerId);
    const start = { x: e.clientX, y: e.clientY, gx: G.x, gy: G.y };
    let drop = null;
    // Raise it above the other floating panels.
    const L = this.layout;
    L.float = [...L.float.filter((x) => x !== G), G];
    this.floats.append(node);
    const mv = (ev) => {
      G.x = Math.round(start.gx + ev.clientX - start.x); G.y = Math.max(0, Math.round(start.gy + ev.clientY - start.y));
      node.style.left = `${G.x}px`; node.style.top = `${G.y}px`;
      node.style.pointerEvents = 'none';
      drop = this.dropAt(ev.clientX, ev.clientY, G);
      node.style.pointerEvents = '';
      if (drop.kind === 'join' && drop.G === G) drop = { kind: 'float' };
      this.hint(drop);
    };
    const up = () => {
      head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
      this.hint(null);
      if (drop && drop.kind !== 'float') {
        this.take(G);
        const plain = { id: G.id, panels: G.panels, active: G.active };
        if (drop.kind === 'join') { drop.G.panels.push(...G.panels); drop.G.active = G.active; }
        else if (drop.kind === 'right') L.right.groups.splice(drop.index, 0, plain);
        else L.bottom.groups.splice(drop.index, 0, plain);
        this.changed();
      } else this.save();
    };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
  }

  // ---- Showing ----

  where(id) {
    const L = this.layout;
    return [...L.right.groups, ...L.bottom.groups, ...L.float].find((G) => G.panels.includes(id)) || null;
  }

  isShown(id) { return !!this.where(id); }

  isOpen(id) {
    const G = this.where(id);
    if (!G) return false;
    if (this.layout.right.iconic && !this.phone && this.layout.right.groups.includes(G)) return this.fly === id;
    return G.active === id;
  }

  show(id, on = true) {
    this.onShow(id, on);
    const L = this.layout;
    const G = this.where(id);
    if (!on) { if (G) this.removePanel(G, id); this.changed(); return; }
    if (G) G.active = id;
    else if (L.right.groups.length) { const last = L.right.groups[L.right.groups.length - 1]; last.panels.push(id); last.active = id; }
    else L.right.groups.push(newGroup([id]));
    // Folded to icons: open just that panel beside the rail.
    if (L.right.iconic && !this.phone && L.right.groups.includes(this.where(id))) { this.save(); this.fly = id; const b = this.right.querySelector(`.wb-icon[data-panel="${id}"]`); this.flyTop = b ? Math.max(0, b.offsetTop - 4) : 0; this.build(); this.draw(); return; }
    this.changed();
    this.right.querySelector(`.wb-tab[data-panel="${id}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  useWorkspace(ws) { if (this.presets[ws]) { this.ws = ws; this.changed(); } }
  resetWorkspace() { this.layouts[this.ws] = this.mend(this.preset(this.ws)); this.changed(); }

  draw(only = null) {
    for (const [id, body] of this.bodies) {
      if (only && !only.includes(id)) continue;
      const fields = () => [...body.querySelectorAll('input, textarea, select')];
      const act = document.activeElement;
      const at = body.contains(act) ? fields().indexOf(act) : -1;
      const cls = at >= 0 ? act.className : '';
      const caret = at >= 0 && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null;
      const scroll = body.scrollTop;
      body.replaceChildren(...[].concat(this.render(id, body) || []).filter(Boolean));
      body.scrollTop = scroll;
      if (at >= 0) {
        const f = fields()[at];
        if (f && f.className === cls) { f.focus({ preventScroll: true }); if (caret && f.setSelectionRange) try { f.setSelectionRange(...caret); } catch { /* not a text field */ } }
      }
    }
  }

  // The Window menu: workspaces, then every panel with a tick.
  windowMenu(close = () => {}) {
    const item = (on, label, fn, ic = null, cls = '') => el('button', { type: 'button', class: `dk-mitem${on ? ' on' : ''} ${cls}`, role: 'menuitemcheckbox', 'aria-checked': String(!!on), onclick: () => { fn(); close(); } },
      el('i', { class: 'dk-tick' }), ic ? icon(ic) : null, el('span', {}, label));
    return el('div', { class: 'dk-menu', role: 'menu' },
      el('div', { class: 'dk-mgroup' }, el('small', {}, 'Workspace'),
        Object.entries(this.presets).map(([k, p]) => item(k === this.ws, p.label, () => this.useWorkspace(k))),
        item(false, `Reset ${this.presets[this.ws].label}`, () => this.resetWorkspace(), null, 'reset'),
        item(this.layout.right.iconic, 'Fold the panels to icons', () => this.fold(!this.layout.right.iconic))),
      el('div', { class: 'dk-mgroup' }, el('small', {}, 'Panels'),
        [...this.panels.values()].map((p) => item(this.isShown(p.id), p.title, () => this.show(p.id, !this.isShown(p.id)), p.icon))));
  }
}
