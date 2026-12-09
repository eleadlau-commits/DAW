// Ripple's logo: a mark and a wordmark, drawn as outlines so they look the same everywhere and take the
// current text colour. (Generated from the Archivo letters of the wordmark, with the shapes below.)
//
//   One pane, one shift. A single upright pane of glass stands over the first stroke (the R's stem).
//   Whatever is behind the pane moves right by 0.07em and softens. Nothing else is added: no colour,
//   no gradient, no outline.
//
//   The five upright strokes of "Ripple" (R, i, p, p, l) are the mark: five bars at the same
//   lengths as in the word (scaled together until the mark is square), staggered up and down like
//   a recording. The wordmark varies the same strokes: a short i with a round dot, a short first p,
//   a long second p, a tall l. The R has an angular outer corner and curved inside corners; the p's
//   stem runs straight into its bowl; the e's lower arm is nearly flat.

import { ui } from 'folio';

const { el } = ui;

let uid = 0;
const html = (s) => { const w = el('span', { class: 'rp-logo' }); w.innerHTML = s; return w.firstChild; };

const R_PATH = 'M92.0 0.0L92.0 -687.0L591.0 -687.0Q781.0 -687.0 781.0 -497.0L781.0 -474.0Q781.0 -411.0 749.5 -358.0Q718.0 -305.0 655.0 -278.0Q760.0 -151.0 801.0 0.0L650.0 0.0Q618.0 -138.0 548.0 -214.0Q512.0 -253.0 466.0 -253.0L267.0 -253.0Q227.0 -253.0 227.0 -213.0L227.0 0.0ZM227.0 -366.0L538.0 -366.0Q588.0 -366.0 615.0 -395.5Q642.0 -425.0 642.0 -473.0Q642.0 -504.0 630.5 -526.5Q619.0 -549.0 595.5 -560.5Q572.0 -572.0 538.0 -572.0L317.0 -572.0Q227.0 -572.0 227.0 -482.0Z';
const WORD_PATH = 'M903.0 0.0L903.0 -394.0L1027.0 -394.0L1027.0 0.0ZM1031.0 -530.0Q1031.0 -557.3 1011.7 -576.7Q992.3 -596.0 965.0 -596.0Q937.7 -596.0 918.3 -576.7Q899.0 -557.3 899.0 -530.0Q899.0 -502.7 918.3 -483.3Q937.7 -464.0 965.0 -464.0Q992.3 -464.0 1011.7 -483.3Q1031.0 -502.7 1031.0 -530.0ZM1154.9 95.0L1154.9 -526.6L1256.0 -527.0L1465.0 -540.0Q1540.7 -538.6 1595.9 -508.8Q1651.2 -479.1 1681.5 -418.1Q1711.8 -357.0 1711.8 -263.0Q1711.8 -170.0 1681.6 -108.7Q1651.5 -47.5 1597.8 -17.7Q1544.2 12.0 1472.5 12.0Q1432.5 12.0 1397.4 3.3Q1362.2 -5.5 1333.9 -22.9Q1305.7 -40.3 1279.0 -66.0L1279.1 95.0ZM1433.1 -93.5Q1482.6 -93.5 1516.1 -111.7Q1549.6 -129.8 1566.9 -165.9Q1584.1 -201.9 1584.1 -255.2L1584.1 -270.7Q1584.1 -325.3 1566.7 -361.4Q1549.3 -397.5 1515.2 -415.3Q1481.2 -433.1 1431.9 -433.1Q1383.4 -433.1 1348.9 -414.3Q1314.4 -395.5 1296.4 -359.0Q1278.5 -322.5 1278.5 -268.8L1278.5 -258.3Q1278.5 -217.9 1289.0 -186.8Q1299.4 -155.7 1319.5 -135.2Q1339.6 -114.7 1368.2 -104.1Q1396.8 -93.5 1433.1 -93.5ZM1816.9 440.0L1816.9 -526.6L1918.0 -527.0L2127.0 -540.0Q2202.7 -538.6 2257.9 -508.8Q2313.2 -479.1 2343.5 -418.1Q2373.8 -357.0 2373.8 -263.0Q2373.8 -170.0 2343.6 -108.7Q2313.5 -47.5 2259.8 -17.7Q2206.2 12.0 2134.5 12.0Q2094.5 12.0 2059.4 3.3Q2024.2 -5.5 1995.9 -22.9Q1967.7 -40.3 1941.0 -66.0L1941.1 440.0ZM2095.1 -93.5Q2144.6 -93.5 2178.1 -111.7Q2211.6 -129.8 2228.9 -165.9Q2246.1 -201.9 2246.1 -255.2L2246.1 -270.7Q2246.1 -325.3 2228.7 -361.4Q2211.3 -397.5 2177.2 -415.3Q2143.2 -433.1 2093.9 -433.1Q2045.4 -433.1 2010.9 -414.3Q1976.4 -395.5 1958.4 -359.0Q1940.5 -322.5 1940.5 -268.8L1940.5 -258.3Q1940.5 -217.9 1951.0 -186.8Q1961.4 -155.7 1981.5 -135.2Q2001.6 -114.7 2030.2 -104.1Q2058.8 -93.5 2095.1 -93.5ZM1154.9 95.0L1154.9 -526.6L1256.0 -527.0L1465.0 -540.0Q1540.7 -538.6 1595.9 -508.8Q1651.2 -479.1 1681.5 -418.1Q1711.8 -357.0 1711.8 -263.0Q1711.8 -170.0 1681.6 -108.7Q1651.5 -47.5 1597.8 -17.7Q1544.2 12.0 1472.5 12.0Q1432.5 12.0 1397.4 3.3Q1362.2 -5.5 1333.9 -22.9Q1305.7 -40.3 1279.0 -66.0L1279.1 95.0ZM1433.1 -93.5Q1482.6 -93.5 1516.1 -111.7Q1549.6 -129.8 1566.9 -165.9Q1584.1 -201.9 1584.1 -255.2L1584.1 -270.7Q1584.1 -325.3 1566.7 -361.4Q1549.3 -397.5 1515.2 -415.3Q1481.2 -433.1 1431.9 -433.1Q1383.4 -433.1 1348.9 -414.3Q1314.4 -395.5 1296.4 -359.0Q1278.5 -322.5 1278.5 -268.8L1278.5 -258.3Q1278.5 -217.9 1289.0 -186.8Q1299.4 -155.7 1319.5 -135.2Q1339.6 -114.7 1368.2 -104.1Q1396.8 -93.5 1433.1 -93.5ZM1816.9 440.0L1816.9 -526.6L1918.0 -527.0L2127.0 -540.0Q2202.7 -538.6 2257.9 -508.8Q2313.2 -479.1 2343.5 -418.1Q2373.8 -357.0 2373.8 -263.0Q2373.8 -170.0 2343.6 -108.7Q2313.5 -47.5 2259.8 -17.7Q2206.2 12.0 2134.5 12.0Q2094.5 12.0 2059.4 3.3Q2024.2 -5.5 1995.9 -22.9Q1967.7 -40.3 1941.0 -66.0L1941.1 440.0ZM2095.1 -93.5Q2144.6 -93.5 2178.1 -111.7Q2211.6 -129.8 2228.9 -165.9Q2246.1 -201.9 2246.1 -255.2L2246.1 -270.7Q2246.1 -325.3 2228.7 -361.4Q2211.3 -397.5 2177.2 -415.3Q2143.2 -433.1 2093.9 -433.1Q2045.4 -433.1 2010.9 -414.3Q1976.4 -395.5 1958.4 -359.0Q1940.5 -322.5 1940.5 -268.8L1940.5 -258.3Q1940.5 -217.9 1951.0 -186.8Q1961.4 -155.7 1981.5 -135.2Q2001.6 -114.7 2030.2 -104.1Q2058.8 -93.5 2095.1 -93.5ZM2479.0 0.0L2479.0 -900.0L2603.0 -900.0L2603.0 0.0ZM3005.0 12.0Q2911.0 12.0 2844.5 -17.5Q2778.0 -47.0 2743.0 -108.0Q2708.0 -169.0 2708.0 -263.0Q2708.0 -356.0 2742.5 -417.0Q2777.0 -478.0 2843.0 -508.5Q2909.0 -539.0 3003.0 -539.0Q3096.0 -539.0 3159.5 -509.0Q3223.0 -479.0 3255.0 -420.5Q3287.0 -362.0 3287.0 -276.0L3287.0 -232.0L2838.0 -232.0Q2840.0 -180.0 2860.5 -147.5Q2881.0 -115.0 2918.5 -100.0Q2956.0 -85.0 3008.0 -85.0Q3056.0 -85.0 3081.0 -92.5Q3106.0 -100.0 3125.5 -117.0Q3145.0 -134.0 3160.0 -182.0L3284.0 -182.0Q3284.0 -125.0 3268.5 -91.5Q3253.0 -58.0 3218.0 -35.0Q3183.0 -12.0 3140.0 -2.0Q3097.0 8.0 3005.0 12.0ZM2838.0 -318.0L3156.0 -318.0Q3156.0 -351.0 3144.5 -374.5Q3133.0 -398.0 3111.5 -412.5Q3090.0 -427.0 3062.5 -434.0Q3035.0 -441.0 3003.0 -441.0Q2955.0 -441.0 2919.5 -427.5Q2884.0 -414.0 2863.5 -386.5Q2843.0 -359.0 2838.0 -318.0Z';
const WORD_W = 3322;                       // width of the letters, font units (1000 per em)

// The wordmark. `size` is the height of the letters' em in pixels; `sub` adds "Flowstate".
export function wordmark({ size = 30, sub = true } = {}) {
  const u = ++uid, h = sub ? 1480 : 1180;
  const svg = `<svg class="rp-wm" viewBox="-40 -1000 ${WORD_W + 80} ${h}" role="img" aria-label="${sub ? 'Ripple: flowstate' : 'Ripple'}" style="overflow:visible;stroke:none;width:auto;height:${(size * h) / 1000}px">
<defs><clipPath id="rpo${u}"><path d="M-40 -1000H${WORD_W + 40}V400H380V-1000Z"/></clipPath><clipPath id="rpp${u}"><rect x="20" y="-1000" width="360" height="1060"/></clipPath>
<filter id="rpb${u}"><feGaussianBlur stdDeviation="4"/></filter></defs>
<g fill="currentColor"><g clip-path="url(#rpo${u})"><path d="${R_PATH}"/></g><path d="${WORD_PATH}"/>
<g clip-path="url(#rpp${u})"><g transform="translate(70 0)" opacity=".72" filter="url(#rpb${u})"><path d="${R_PATH}"/></g></g></g>
<rect x="20" y="-1000" width="360" height="1060" fill="currentColor" fill-opacity=".035"/>
<rect x="20" y="-1000" width="16" height="1060" fill="currentColor" fill-opacity=".6"/>
<rect x="364" y="-1000" width="12" height="1060" fill="currentColor" fill-opacity=".14"/>
${sub ? `<text transform="translate(20 405) scale(1 .72)" font-family="Instrument Serif, serif" font-style="italic" font-size="320" textLength="${WORD_W / 2 - 20}" lengthAdjust="spacing" fill="currentColor" fill-opacity=".72">Flowstate</text>` : ''}</svg>`;
  return html(svg);
}

// The mark: five bars at the lengths of the five strokes, [x, bottom, top] in font units.
const BARS = [[0, 0.0, 593.8], [224, 95.1, 435.6], [448, -51.9, 485.7], [672, 69.1, 904.9], [896, -95.1, 682.8]];
const BAR_W = 124;
const MARK_W = 1020;
const PAD = 70;

// `sub` puts a small "Flowstate" under the mark, as wide as the mark.
export function logo(size = 40, { sub = false } = {}) {
  const u = ++uid;
  const ys = BARS.flatMap((b) => [b[1], b[2]]);
  const top = -(Math.max(...ys) + PAD), bottom = -Math.min(...ys) + PAD, h = bottom - top, w = MARK_W + 120;
  const [g0, gb, gt] = BARS[0];
  const py = -(gt + PAD), ph = gt - gb + 2 * PAD;
  const bars = BARS.slice(1).map(([x, b, t]) => `M${x} ${-b}V${-t}H${x + BAR_W}V${-b}Z`).join('');
  const extra = sub ? 330 : 0;
  const svg = `<svg class="rp-mk" viewBox="-60 ${top} ${w} ${h + extra}" aria-hidden="true" style="overflow:visible;stroke:none;width:auto;height:${(size * (h + extra)) / h}px">
<defs><clipPath id="rpm${u}"><rect x="-40" y="${py}" width="230" height="${ph}"/></clipPath><filter id="rpn${u}"><feGaussianBlur stdDeviation="3"/></filter></defs>
<g fill="currentColor"><path d="${bars}"/><g clip-path="url(#rpm${u})"><rect x="70" y="${-gt}" width="${BAR_W}" height="${gt - gb}" opacity=".72" filter="url(#rpn${u})"/></g></g>
<rect x="-40" y="${py}" width="230" height="${ph}" fill="currentColor" fill-opacity=".035"/>
<rect x="-40" y="${py}" width="14" height="${ph}" fill="currentColor" fill-opacity=".6"/>
<rect x="176" y="${py}" width="10" height="${ph}" fill="currentColor" fill-opacity=".14"/>
${sub ? `<text transform="translate(-60 ${bottom + 250}) scale(1 .72)" font-family="Instrument Serif, serif" font-style="italic" font-size="300" textLength="${w}" lengthAdjust="spacing" fill="currentColor" fill-opacity=".72">Flowstate</text>` : ''}</svg>`;
  return html(svg);
}
