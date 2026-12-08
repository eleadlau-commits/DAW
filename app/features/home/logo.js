// Ripple's mark: an R with a pane of glass standing over its left half. Seen through the pane the
// letter shifts a little sideways and softens, the way thick glass bends what's behind it.
// Drawn in the current text colour, so it suits every skin.

let n = 0;

export function logo(size = 40) {
  const id = `rpl${++n}`;
  const wrap = document.createElement('span');
  wrap.className = 'rp-logo';
  wrap.setAttribute('aria-hidden', 'true');
  const R = (x, extra = '') => `<text x="${x}" y="50" font-family="Instrument Serif, Georgia, serif" font-size="52" text-anchor="middle" fill="currentColor" ${extra}>R</text>`;
  wrap.innerHTML = `
<svg viewBox="0 0 64 64" width="${size}" height="${size}">
  <defs>
    <clipPath id="${id}in"><rect x="8" y="6" width="22" height="52" rx="2"/></clipPath>
    <mask id="${id}out"><rect width="64" height="64" fill="#fff"/><rect x="8" y="6" width="22" height="52" rx="2" fill="#000"/></mask>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/>
    </linearGradient>
    <filter id="${id}b"><feGaussianBlur stdDeviation=".45"/></filter>
  </defs>
  <g mask="url(#${id}out)">${R(33)}</g>
  <g clip-path="url(#${id}in)" filter="url(#${id}b)" opacity=".78">${R(36.5)}</g>
  <rect x="8" y="6" width="22" height="52" rx="2" fill="url(#${id}g)" opacity=".5"/>
  <path d="M8.5 6.5v51" stroke="#fff" stroke-opacity=".9" stroke-width="1"/>
  <path d="M29.5 6.5v51" stroke="currentColor" stroke-opacity=".18" stroke-width="1"/>
</svg>`;
  return wrap;
}
