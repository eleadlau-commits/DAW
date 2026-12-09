// The room's canvas: an endless sheet you pan and zoom. Holds a `world` element that every
// object lives in, positioned in canvas units; converts between screen and canvas points.
//
// Pan: drag empty space (or anywhere with the hand tool, the middle button or Space held), two
// fingers, or the wheel / trackpad. Zoom: Ctrl/⌘ + wheel or pinch, about the pointer.

const MIN = 0.15;
const MAX = 4;

export class Canvas {
  constructor(host, { onChange = () => {}, canPan = () => true } = {}) {
    this.host = host;
    this.onChange = onChange;
    this.canPan = canPan;
    this.x = 0; this.y = 0; this.z = 1;
    this.world = document.createElement('div');
    this.world.className = 'rp-world';
    host.append(this.world);
    this.pointers = new Map();
    host.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    host.addEventListener('pointerdown', (e) => this.down(e));
    host.addEventListener('pointermove', (e) => this.move(e));
    host.addEventListener('pointerup', (e) => this.up(e));
    host.addEventListener('pointercancel', (e) => this.up(e));
  }

  apply() {
    this.world.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.z})`;
    this.host.style.setProperty('--z', this.z);
    this.host.style.backgroundPosition = `${this.x}px ${this.y}px`;
    this.host.style.backgroundSize = `${28 * this.z}px ${28 * this.z}px`;
    // While the view moves, the world is one GPU layer (smooth); once it settles, the layer is
    // dropped so the browser redraws text and pictures sharp at the new zoom instead of
    // stretching a picture taken at the old one (that stretch was the blur).
    this.world.classList.add('moving');
    clearTimeout(this.settle);
    this.settle = setTimeout(() => this.world.classList.remove('moving'), 160);
    this.onChange(this);
  }

  // Screen (client) point → canvas point, and back.
  toCanvas(cx, cy) {
    const r = this.host.getBoundingClientRect();
    return { x: (cx - r.left - this.x) / this.z, y: (cy - r.top - this.y) / this.z };
  }

  toScreen(p) {
    const r = this.host.getBoundingClientRect();
    return { x: r.left + this.x + p.x * this.z, y: r.top + this.y + p.y * this.z };
  }

  zoomAt(z, cx, cy) {
    const r = this.host.getBoundingClientRect();
    const nz = Math.max(MIN, Math.min(MAX, z));
    const px = cx - r.left; const py = cy - r.top;
    this.x = px - ((px - this.x) / this.z) * nz;
    this.y = py - ((py - this.y) / this.z) * nz;
    this.z = nz;
    this.apply();
  }

  zoomBy(f) {
    const r = this.host.getBoundingClientRect();
    this.zoomAt(this.z * f, r.left + r.width / 2, r.top + r.height / 2);
  }

  // Frames a box (canvas units) in the view, with a margin.
  fit(box, margin = null) {
    const r = this.host.getBoundingClientRect();
    if (!box || !r.width) return;
    if (margin == null) margin = Math.max(12, Math.min(60, r.width * 0.04));
    const w = Math.max(1, box.right - box.left); const h = Math.max(1, box.bottom - box.top);
    this.z = Math.max(MIN, Math.min(1.25, Math.min((r.width - margin * 2) / w, (r.height - margin * 2) / h)));
    this.x = (r.width - w * this.z) / 2 - box.left * this.z;
    this.y = (r.height - h * this.z) / 2 - box.top * this.z;
    this.apply();
  }

  wheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      this.zoomAt(this.z * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
    } else {
      this.x -= e.deltaX; this.y -= e.deltaY;
      this.apply();
    }
  }

  down(e) {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) { this.pinch = this.pinchState(); this.pan = null; return; }
    const onEmpty = e.target === this.host || e.target === this.world || e.target.closest?.('.rp-pan-ok');
    if ((onEmpty || e.button === 1 || this.canPan(e)) && (e.button === 0 || e.button === 1)) {
      this.pan = { sx: e.clientX, sy: e.clientY, x: this.x, y: this.y, moved: false, empty: onEmpty };
      this.host.setPointerCapture?.(e.pointerId);
    }
  }

  move(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const now = this.pinchState();
      const z = this.pinch.z * (now.d / this.pinch.d);
      this.x = this.pinch.x + (now.cx - this.pinch.cx);
      this.y = this.pinch.y + (now.cy - this.pinch.cy);
      this.zoomAt(z, now.cx, now.cy);
      this.pinch = { ...this.pinchState(), z: this.z, x: this.x, y: this.y };
      return;
    }
    if (!this.pan) return;
    const dx = e.clientX - this.pan.sx; const dy = e.clientY - this.pan.sy;
    if (!this.pan.moved && Math.hypot(dx, dy) < 3) return;
    this.pan.moved = true;
    this.panned = true;
    this.host.classList.add('panning');
    this.x = this.pan.x + dx; this.y = this.pan.y + dy;
    this.apply();
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const p = this.pan;
    this.pan = null;
    this.host.classList.remove('panning');
    // A click on empty space (not a pan) clears the selection.
    if (p && !p.moved && p.empty && e.type === 'pointerup') this.host.dispatchEvent(new CustomEvent('emptyclick', { detail: this.toCanvas(e.clientX, e.clientY) }));
  }

  pinchState() {
    const [a, b] = [...this.pointers.values()];
    return { d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: this.z, x: this.x, y: this.y };
  }
}

// Follows one pointer from a pointerdown until it lets go, in canvas units.
// onMove(p, { dx, dy, e }) and onEnd(p, { moved, e }); a press that doesn't move past `slop`
// screen pixels counts as a click (moved: false).
export function drag(canvas, e, { onStart, onMove, onEnd, slop = 4 } = {}) {
  e.stopPropagation();
  const target = e.currentTarget;
  target.setPointerCapture?.(e.pointerId);
  const start = canvas.toCanvas(e.clientX, e.clientY);
  const sx = e.clientX; const sy = e.clientY;
  let moved = false;
  const mv = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < slop) return;
    if (!moved) { moved = true; onStart?.(start, ev); }
    const p = canvas.toCanvas(ev.clientX, ev.clientY);
    onMove?.(p, { dx: p.x - start.x, dy: p.y - start.y, e: ev });
  };
  const end = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    target.removeEventListener('pointermove', mv);
    target.removeEventListener('pointerup', end);
    target.removeEventListener('pointercancel', end);
    const p = canvas.toCanvas(ev.clientX, ev.clientY);
    onEnd?.(p, { moved, dx: p.x - start.x, dy: p.y - start.y, e: ev, cancelled: ev.type === 'pointercancel' });
  };
  target.addEventListener('pointermove', mv);
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
}
