// Ripple's mark and wordmark: one rule, used everywhere.
//
//   One pane, one shift. A single upright pane of glass stands over the R. Its width is 0.36 of
//   the type size (the R's stem and the start of its bowl); it runs a little above the cap height
//   and below the baseline. Whatever is behind the pane moves right by 0.07 of the type size and
//   softens. Nothing else is added: no colour, no gradient, no outline.
//
// The mark is that R alone; the wordmark is "Ripple" with the same pane on the same R; the
// descriptor "flowstate" hangs from the pane's left edge in spaced capitals. Because the pane is
// the same object as the panes on Home and the pin on their side, the logo is the app in little.
// Built from live type (Instrument Serif and Instrument Sans), so it is crisp at every size and
// takes the current text colour.

import { ui } from 'folio';

const { el } = ui;

// The R behind its pane.
function glassR() {
  return el('span', { class: 'rp-gr' }, 'R', el('span', { class: 'rp-gr-pane', 'data-l': 'R' }));
}

// The mark: the R alone. `size` is the type size in pixels.
export function logo(size = 40) {
  return el('span', { class: 'rp-logo rp-mark', style: `--ts:${size}px`, 'aria-hidden': 'true' }, glassR());
}

// The wordmark, with the descriptor under it unless `sub` is false.
export function wordmark({ size = 30, sub = true } = {}) {
  return el('span', { class: 'rp-logo rp-wordmark', style: `--ts:${size}px`, role: 'img', 'aria-label': sub ? 'Ripple: flowstate' : 'Ripple' },
    el('span', { class: 'rp-wm-word', 'aria-hidden': 'true' }, glassR(), 'ipple'),
    sub ? el('span', { class: 'rp-wm-sub', 'aria-hidden': 'true' }, 'flowstate') : null);
}
