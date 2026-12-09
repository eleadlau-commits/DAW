// Two panels about what a thing has been:
//   Versions: a recording's stacked takes, or a box's lyric versions side by side, so you can
//             compare them and star the one the song uses.
//   History:  where it came from and what grew from it (its lineage, as a small tree), its fate,
//             and moving it on: grow something from it, send it to another song, bin it.

import { ui } from 'folio';
import { icon } from './icons.js';
import { section, btn, iconBtn, takesParts, lifeParts } from './panel.js';

const { el } = ui;
const letter = (i) => String.fromCharCode(65 + (i % 26));
const selectedItem = (R) => (R.cur.sel?.type === 'item' ? R.m.item(R.cur.sel.id) : null);

export function versionsPanel(R) {
  const m = R.m;
  const item = selectedItem(R);
  if (!item) return el('p', { class: 'pn-note pn-pad' }, 'Select a recording to see its takes, or lyrics or a note to see its versions side by side.');
  if (item.kind === 'memo') return takesParts(R, item);
  if (!item.versions) return el('p', { class: 'pn-note pn-pad' }, 'Pictures have no versions.');
  const vs = item.versions;
  return [
    el('div', { class: 'vr-cards' }, vs.map((v, i) => {
      const on = v.id === item.active;
      return el('div', { class: `vr-card${on ? ' on' : ''}` },
        el('div', { class: 'vr-head' },
          el('button', { type: 'button', class: 'pn-star', title: on ? 'The version in use' : 'Use this version', 'aria-label': `Use version ${letter(i)}`, onclick: () => m.chooseVersion(item.id, v.id) }, icon(on ? 'starOn' : 'star')),
          el('b', {}, `Version ${letter(i)}`), on ? el('em', {}, 'in use') : null,
          iconBtn('plus', `A new version, copied from ${letter(i)}`, () => m.addVersion(item.id, v.text), 'vr-copy'),
          vs.length > 1 ? iconBtn('trash', `Delete version ${letter(i)}`, () => { m.removeVersion(item.id, v.id); R.toast(`Version ${letter(i)} deleted. Ctrl+Z brings it back.`); }, 'vr-del') : null),
        el('p', { class: `vr-text k-${item.kind}` }, v.text || 'Empty'));
    })),
    el('div', { class: 'dk-foot' }, btn('New version', () => m.addVersion(item.id), { ic: 'plus', title: 'A copy of the version in use, to try something else' }),
      el('small', { class: 'pn-hint' }, 'Edit the one in use in Properties.')),
  ];
}

export function historyPanel(R) {
  const m = R.m;
  const room = R.room;
  const item = selectedItem(R);
  if (!item) return el('p', { class: 'pn-note pn-pad' }, 'Select something to see where it came from and what grew from it.');
  const fates = m.fates(room.id);
  const node = (it, cls = '') => el('button', { type: 'button', class: `hs-node k-${it.kind} ${cls}`, title: 'Select it', onclick: () => { R.select({ type: 'item', id: it.id }); R.reveal(it.id); } },
    icon(it.kind), el('span', {}, m.headline(it, 30)), el('i', { class: `pn-fdot f-${fates.get(it.id)?.fate || 'loose'}` }));
  const parents = m.parents(item.id);
  const grand = parents.flatMap((p) => m.parents(p.id));
  const kids = m.children(item.id);
  const fate = fates.get(item.id)?.fate || 'loose';
  const why = { song: 'In the song: it is on the time scale, or hung on it.', feeding: 'Feeding the song: something in the song grew from it.', loose: 'Undecided: not in the song yet.', bin: 'In the bin: kept, but out of the way.' }[fate];
  return [
    section('Lineage', el('div', { class: 'hs-tree' },
      grand.length ? el('div', { class: 'hs-level' }, grand.map((p) => node(p, 'far'))) : null,
      parents.length ? el('div', { class: 'hs-level' }, parents.map((p) => node(p))) : el('small', { class: 'pn-hint' }, 'Nothing it grew from.'),
      el('div', { class: 'hs-level me' }, node(item, 'me')),
      kids.length ? el('div', { class: 'hs-level' }, kids.map((k) => node(k))) : el('small', { class: 'pn-hint' }, 'Nothing has grown from it yet.'))),
    section('Fate', el('p', { class: `pn-note hs-fate f-${fate}` }, why)),
    section('Move it on', lifeParts(R, item)),
  ];
}

