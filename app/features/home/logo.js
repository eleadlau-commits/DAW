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

// The four upright strokes of "ipple" are the level bars of a sound-wave symbol. Each preset gives
// every stroke as [bottom, top] in em from the baseline (the type's own lengths are i [0, .527],
// p down to -.181, l [0, .724]); a p keeps its bowl and only its descender is lengthened.
export const WAVES = {
  type: { i: [0, .527], p1: -.181, p2: -.181, l: [0, .724] },                  // plain type
  soft: { i: [0, .527], p1: -.34, p2: -.181, l: [0, .86] },                    // a hint of a wave
  wave: { i: [-.12, .527], p1: -.46, p2: -.26, l: [0, .98] },                  // low, deep, mid, high
  crest: { i: [-.08, .527], p1: -.38, p2: -.54, l: [0, 1.02] },               // rising to the right, like a level meter
};
const STEM_X = .0699, STEM_W = .1242, P_DESC = -.181, DOT_GAP = .087, DOT_H = .11;

const bar = (x, lo, hi, w = STEM_W) =>
  el('span', { class: 'rp-bar', style: `left:${x}em;width:${w}em;bottom:${lo}em;height:${(hi - lo).toFixed(3)}em` });

// One stroke letter: its glyph, with the stroke drawn as a bar of the chosen length.
function stroke(ch, spec) {
  if (ch === 'p') {
    return el('span', { class: 'rp-st' }, el('span', { class: 'rp-an' },
      spec < P_DESC ? bar(STEM_X, spec, P_DESC + .03) : null), ch);
  }
  const [lo, hi] = spec;
  const parts = [bar(STEM_X, lo, hi)];
  if (ch === 'i') parts.push(bar(STEM_X, hi + DOT_GAP, hi + DOT_GAP + DOT_H));
  return el('span', { class: 'rp-st rp-st-bar' }, el('span', { class: 'rp-an' }, ...parts), el('span', { class: 'rp-gh' }, ch));
}

// The wordmark, with the descriptor under it unless `sub` is false. `wave` names a preset above.
export function wordmark({ size = 30, sub = true, wave = 'type' } = {}) {
  const w = WAVES[wave] || WAVES.type;
  const drop = Math.max(0, -Math.min(w.p1, w.p2, w.i[0], w.l[0]) - .18);   // how far the strokes hang below the type
  return el('span', { class: 'rp-logo rp-wordmark', style: `--ts:${size}px;--drop:${drop.toFixed(3)}em`, role: 'img', 'aria-label': sub ? 'Ripple: flowstate' : 'Ripple' },
    el('span', { class: 'rp-wm-word', 'aria-hidden': 'true' }, glassR(), stroke('i', w.i), stroke('p', w.p1), stroke('p', w.p2), stroke('l', w.l), 'e'),
    sub ? el('span', { class: 'rp-wm-sub', 'aria-hidden': 'true' }, 'flowstate') : null);
}

// A first sketch of the next mark: five upright bars, centred on one line like a voice-memo
// recording. `pane` stands the one glass pane over the first bar (same rule as the R: the bar behind
// it moves right and softens). Not used by the app yet; the app still shows the type wordmark.
export const BARS = [.34, .66, 1, .58, .26];       // heights in em, centred on the middle line
export function waveMark({ size = 40, bars = BARS, pane = true } = {}) {
  return el('span', { class: 'rp-logo rp-wv', style: `--ts:${size}px`, 'aria-hidden': 'true' },
    ...bars.map((h, i) => el('span', { class: 'rp-wv-b' + (pane && i === 0 ? ' rp-wv-g' : ''), style: `height:${h}em` },
      pane && i === 0 ? el('span', { class: 'rp-wv-pane' }, el('span', { class: 'rp-wv-s', style: `height:${h}em` })) : null)));
}

// The five bars are the five letters of "ipple" (the pane stands over the R). `expandMark` is one
// lockup driven by a single number, --t: at 0 it is the bar mark; at 1 it is the wordmark. Each bar
// becomes its letter's stroke (i, p, p, l keep their bar, which grows into the stem; the e's bar fades
// into the e), the R opens out under the pane, and "flowstate" arrives last. Set `t` for a still
// frame, or toggle the `open` class (click) for the animation.
const mix = (a, b) => `calc(${a}em + ${(b - a).toFixed(4)}em * var(--t))`;
const ADV = { R: .845, i: .264, p: .674, l: .264, e: .673 };
const BAR_W = .1, BAR_GAP = .08, MID = .27;                       // collapsed bar width, gap, and centre line above the baseline
// [bottom, top] of each letter's stem in the open wordmark.
const OPEN = { i: [0, .527], p: [P_DESC, .527], l: [0, .724], e: [MID - .13, MID + .13] };
function exBar(ch, h) {
  const [lo, hi] = OPEN[ch];
  const fade = ch === 'e' ? 'opacity:calc(1 - var(--t) * 2.2);' : '';
  return el('span', { class: 'rp-bar', style: `left:${mix(0, STEM_X)};width:${mix(BAR_W, STEM_W)};bottom:${mix(MID - h / 2, lo)};height:${mix(h, hi - lo)};${fade}` });
}
function exSlot(ch, h, bar = true) {
  const solid = ch !== 'e';
  return el('span', { class: 'rp-ex-slot', style: `width:${mix(BAR_W + BAR_GAP, ADV[ch] - .012)}` },
    el('span', { class: 'rp-an' }, exBar(ch, h)),
    el('span', { class: 'rp-ex-gh' }, ch));
}
export function expandMark({ size = 70, t = 0, open = false, sub = true, bars = BARS, toggle = false } = {}) {
  const [hi, ...rest] = bars;
  const R = el('span', { class: 'rp-gr rp-ex-r', style: `width:${mix(0, ADV.R)}` }, 'R', el('span', { class: 'rp-gr-pane rp-ex-pane', 'data-l': 'R' },
    el('span', { class: 'rp-ex-ghost', style: `top:${(.12 + .829 - MID - hi / 2).toFixed(3)}em;height:${hi}em` })));
  const iBar = el('span', { class: 'rp-an' }, el('span', { class: 'rp-bar', style: `left:${mix(0, STEM_X)};width:${mix(BAR_W, STEM_W)};bottom:0;height:${OPEN.i[1]}em;opacity:calc(var(--t) * 1.6 - .3)` }));
  const iSlot = el('span', { class: 'rp-ex-slot', style: `width:${mix(BAR_W + BAR_GAP, ADV.i - .012)}` }, iBar, el('span', { class: 'rp-ex-gh' }, 'i'));
  const slots = [exSlot('p', rest[0]), exSlot('p', rest[1]), exSlot('l', rest[2]), exSlot('e', rest[3])];
  const out = el('span', { class: 'rp-logo rp-wordmark rp-ex' + (open ? ' open' : ''), style: `--ts:${size}px;--t:${t};`, role: 'img', 'aria-label': sub ? 'Ripple: flowstate' : 'Ripple' },
    el('span', { class: 'rp-wm-word', 'aria-hidden': 'true' }, R, iSlot, ...slots),
    sub ? el('span', { class: 'rp-wm-sub', 'aria-hidden': 'true' }, 'flowstate') : null);
  if (toggle) out.addEventListener('click', () => out.classList.toggle('open'));
  return out;
}
