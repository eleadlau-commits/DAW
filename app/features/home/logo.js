// Ripple's mark: an R seen through a pane of glass. The letter is drawn three times (a warm and a
// cool copy just apart, the way thick glass splits light at its edges) and the whole is bent by a
// slowly moving ripple, so it never sits quite still.

let n = 0;

export function logo(size = 44) {
  const id = `rpl${++n}`;
  const wrap = document.createElement('span');
  wrap.className = 'rp-logo';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `
<svg viewBox="0 0 64 64" width="${size}" height="${size}">
  <defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#46d1e0"/><stop offset=".55" stop-color="#9b8cff"/><stop offset="1" stop-color="#ff8a76"/>
    </linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="${id}r" cx=".3" cy=".25" r=".9">
      <stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/>
    </radialGradient>
    <filter id="${id}f" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.022 0.045" numOctaves="2" seed="7" result="n">
        <animate attributeName="baseFrequency" dur="14s" values="0.022 0.045;0.03 0.03;0.022 0.045" repeatCount="indefinite"/>
      </feTurbulence>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <clipPath id="${id}c"><rect x="4" y="4" width="56" height="56" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#${id}c)">
    <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#${id}g)" opacity=".22"/>
    <circle cx="16" cy="50" r="22" fill="#46d1e0" opacity=".28" filter="url(#${id}f)"/>
    <circle cx="52" cy="14" r="18" fill="#ff8a76" opacity=".22" filter="url(#${id}f)"/>
    <g filter="url(#${id}f)" font-family="Instrument Serif, Georgia, serif" font-size="50" text-anchor="middle">
      <text x="30.6" y="49" fill="#ff5f6d" opacity=".75">R</text>
      <text x="33.4" y="49" fill="#3ee6ff" opacity=".75">R</text>
      <text x="32" y="49" fill="#f4f6ff">R</text>
    </g>
    <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#${id}r)"/>
    <path d="M4 4h56v22C44 30 22 18 4 30z" fill="url(#${id}s)"/>
  </g>
  <rect x="4.5" y="4.5" width="55" height="55" rx="15.5" fill="none" stroke="#fff" stroke-opacity=".32"/>
</svg>`;
  return wrap;
}
