// Docked panels, as in a desktop editor: each job has its own panel (Properties, Transform,
// Appearance, Objects; Comment layers, Comments), panels stack in dock columns, and each column
// can collapse to a strip of icons. A panel folds to its title bar, and can be closed and brought
// back from the Window menu. Where everything is, is remembered.
//
// new Docks({ docks: [{ id, label, panels: [{ id, title, icon }] }], render(panelId, body), state, save })
//   .node            the docks, side by side
//   .draw()          redraws every open panel's body (keeping the focus and caret where they were)
//   .windowMenu()    an element listing every panel with a tick, to show or hide it
// state: { iconic: { [dockId]: true }, shut: [panelId], folded: [panelId] }

import { ui } from 'folio';
import { icon } from './icons.js';

const { el } = ui;

export class Docks {
  constructor({ docks, render, state = {}, save = () => {} }) {
    this.docks = docks;
    this.render = render;
    this.state = { iconic: { ...(state.iconic || {}) }, shut: new Set(state.shut || []), folded: new Set(state.folded || []) };
    this.save = () => save({ iconic: this.state.iconic, shut: [...this.state.shut], folded: [...this.state.folded] });
    this.node = el('div', { class: 'dk-docks' });
    this.bodies = new Map();
    this.build();
  }

  panels() { return this.docks.flatMap((d) => d.panels.map((p) => ({ ...p, dock: d.id }))); }

  build() {
    this.bodies.clear();
    const cols = this.docks.map((d) => {
      const open = d.panels.filter((p) => !this.state.shut.has(p.id));
      if (!open.length) return null;
      const iconic = !!this.state.iconic[d.id];
      const toggle = el('button', { type: 'button', class: 'dk-collapse', title: iconic ? `Expand ${d.label}` : `Collapse ${d.label} to icons`, 'aria-label': iconic ? `Expand ${d.label}` : `Collapse ${d.label} to icons`,
        onclick: () => { this.state.iconic[d.id] = !iconic || undefined; this.save(); this.build(); this.draw(); } }, el('i', { class: `dk-arrows${iconic ? ' out' : ''}` }));
      if (iconic) {
        return el('div', { class: 'dk-col iconic', 'data-dock': d.id, 'aria-label': d.label },
          el('div', { class: 'dk-bar' }, toggle),
          open.map((p) => el('button', { type: 'button', class: 'dk-icon', title: p.title, 'aria-label': p.title,
            onclick: () => { delete this.state.iconic[d.id]; this.state.folded.delete(p.id); this.save(); this.build(); this.draw(); this.reveal(p.id); } }, icon(p.icon))));
      }
      return el('div', { class: 'dk-col', 'data-dock': d.id, 'aria-label': d.label },
        el('div', { class: 'dk-bar' }, el('span', { class: 'dk-label' }, d.label), toggle),
        el('div', { class: 'dk-stack' }, open.map((p) => this.frame(p))));
    });
    this.node.replaceChildren(...cols.filter(Boolean));
  }

  frame(p) {
    const folded = this.state.folded.has(p.id);
    const body = el('div', { class: 'dk-body', 'data-panel': p.id });
    if (!folded) this.bodies.set(p.id, body);
    return el('section', { class: `dk-panel${folded ? ' folded' : ''}`, 'data-panel': p.id },
      el('header', { class: 'dk-head' },
        el('button', { type: 'button', class: 'dk-fold', 'aria-expanded': String(!folded), title: folded ? `Unfold ${p.title}` : `Fold ${p.title}`,
          onclick: () => { if (folded) this.state.folded.delete(p.id); else this.state.folded.add(p.id); this.save(); this.build(); this.draw(); } },
        el('i', { class: 'dk-chev' }), icon(p.icon), el('span', {}, p.title)),
        el('button', { type: 'button', class: 'dk-x', title: `Close ${p.title} (Window menu brings it back)`, 'aria-label': `Close ${p.title}`,
          onclick: () => this.show(p.id, false) }, icon('close'))),
      folded ? null : body);
  }

  show(id, on) {
    if (on) { this.state.shut.delete(id); this.state.folded.delete(id); const d = this.panels().find((p) => p.id === id)?.dock; if (d) delete this.state.iconic[d]; }
    else this.state.shut.add(id);
    this.save(); this.build(); this.draw();
    if (on) this.reveal(id);
  }

  reveal(id) { this.node.querySelector(`.dk-panel[data-panel="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }

  isOpen(id) {
    const p = this.panels().find((x) => x.id === id);
    return !!p && !this.state.shut.has(id) && !this.state.folded.has(id) && !this.state.iconic[p.dock];
  }

  draw(only = null) {
    for (const [id, body] of this.bodies) {
      if (only && !only.includes(id)) continue;
      // Keep the focus (and the caret) and the scroll where they were.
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

  // Window menu: every panel, ticked when shown; and a way back to the standard layout.
  windowMenu(close = () => {}) {
    const rows = this.docks.map((d) => el('div', { class: 'dk-mgroup' }, el('small', {}, d.label),
      d.panels.map((p) => el('button', { type: 'button', class: `dk-mitem${this.state.shut.has(p.id) ? '' : ' on'}`, role: 'menuitemcheckbox', 'aria-checked': String(!this.state.shut.has(p.id)),
        onclick: () => { this.show(p.id, this.state.shut.has(p.id)); close(); } }, el('i', { class: 'dk-tick' }), icon(p.icon), el('span', {}, p.title)))));
    return el('div', { class: 'dk-menu', role: 'menu' }, rows,
      el('button', { type: 'button', class: 'dk-mitem reset', onclick: () => { this.state = { iconic: {}, shut: new Set(), folded: new Set() }; this.save(); this.build(); this.draw(); close(); } }, el('i', { class: 'dk-tick' }), el('span', {}, 'Reset panels')));
  }
}
