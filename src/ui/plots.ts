// Instrument plots. Drag on any plot to move the setting along its x axis.
import type { Store } from '../engine/store';
import { reading, magnetB, carriers, B_SAT, I_KNEE } from '../physics/hall';
import { ticks } from './format';

export const PAL = {
  grid: 'rgba(233,230,221,0.05)', axis: 'rgba(233,230,221,0.2)', text: '#7d8790',
  ivory: '#e8e2d2', gold: '#e9c47c', teal: '#5fd0c3', coral: '#e0907a', faint: '#4d5761', blue: '#8fa8ff',
};
const MONO = '500 10px "IBM Plex Mono", "IBM Plex Sans", ui-monospace, monospace';

abstract class Plot {
  canvas = document.createElement('canvas');
  ctx = this.canvas.getContext('2d')!;
  w = 0; h = 0; dpr = 1;
  pad = { l: 36, r: 12, t: 12, b: 24 };
  x0 = 0; x1 = 1; y0 = 0; y1 = 1;
  private dragging = false;

  constructor(public host: HTMLElement, public st: Store) {
    host.appendChild(this.canvas);
    new ResizeObserver(() => this.resize()).observe(host);
    this.canvas.addEventListener('pointerdown', (e) => { this.dragging = true; this.canvas.setPointerCapture(e.pointerId); this.pick(e); });
    this.canvas.addEventListener('pointermove', (e) => { if (this.dragging) this.pick(e); });
    const up = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);
  }
  resize() {
    const r = this.host.getBoundingClientRect();
    if (r.width < 10) return;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`; this.canvas.style.height = `${this.h}px`;
    this.draw();
  }
  get pw() { return this.w - this.pad.l - this.pad.r; }
  get ph() { return this.h - this.pad.t - this.pad.b; }
  X(v: number) { return this.pad.l + ((v - this.x0) / (this.x1 - this.x0)) * this.pw; }
  Y(v: number) { return this.pad.t + (1 - (v - this.y0) / (this.y1 - this.y0)) * this.ph; }
  invX(px: number) { return this.x0 + ((px - this.pad.l) / this.pw) * (this.x1 - this.x0); }
  pick(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); this.onPick(Math.max(this.x0, Math.min(this.x1, this.invX(e.clientX - r.left)))); }
  onPick(_x: number) {}
  begin(): boolean {
    if (!this.w || !this.host.offsetParent) return false;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h);
    c.font = MONO; c.textBaseline = 'middle';
    return true;
  }
  axes(xl: string, fx: (v: number) => string, fy: (v: number) => string, yt: number[], xt?: number[]) {
    const c = this.ctx;
    c.lineWidth = 1; c.strokeStyle = PAL.grid;
    const xs = xt ?? ticks(this.x0, this.x1, Math.max(3, Math.floor(this.pw / 64)));
    c.beginPath();
    for (const v of xs) { const x = Math.round(this.X(v)) + 0.5; c.moveTo(x, this.pad.t); c.lineTo(x, this.pad.t + this.ph); }
    for (const v of yt) { const y = Math.round(this.Y(v)) + 0.5; c.moveTo(this.pad.l, y); c.lineTo(this.pad.l + this.pw, y); }
    c.stroke();
    c.strokeStyle = PAL.axis; c.strokeRect(this.pad.l + 0.5, this.pad.t + 0.5, this.pw - 1, this.ph - 1);
    c.fillStyle = PAL.text; c.textAlign = 'center';
    for (const v of xs) c.fillText(fx(v), this.X(v), this.pad.t + this.ph + 10);
    c.textAlign = 'right';
    for (const v of yt) c.fillText(fy(v), this.pad.l - 5, this.Y(v));
    c.fillText(xl, this.pad.l + this.pw, this.h - 4);
  }
  clip() { const c = this.ctx; c.save(); c.beginPath(); c.rect(this.pad.l, this.pad.t, this.pw, this.ph); c.clip(); }
  path(xs: ArrayLike<number>, ys: ArrayLike<number>, color: string, width = 1.6, dash: number[] = []) {
    const c = this.ctx; c.beginPath();
    for (let i = 0; i < xs.length; i++) { const px = this.X(xs[i]), py = this.Y(ys[i]); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.setLineDash(dash); c.strokeStyle = color; c.lineWidth = width; c.stroke(); c.setLineDash([]);
  }
  dot(x: number, y: number, color: string) {
    const c = this.ctx; c.fillStyle = color; c.beginPath(); c.arc(this.X(x), this.Y(y), 3.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#0d1216'; c.lineWidth = 1.5; c.stroke();
  }
  vline(x: number, color = 'rgba(226,180,87,0.6)') {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.setLineDash([3, 3]); c.lineWidth = 1;
    c.beginPath(); c.moveTo(this.X(x) + 0.5, this.pad.t); c.lineTo(this.X(x) + 0.5, this.pad.t + this.ph); c.stroke(); c.restore();
  }
  tag(text: string, x: number, y: number, color = PAL.text, align: CanvasTextAlign = 'left') { const c = this.ctx; c.fillStyle = color; c.textAlign = align; c.fillText(text, x, y); }
  abstract draw(): void;
}

/** coil current that gives field |B| (inverse of the calibration curve) */
const coilFor = (B: number) => I_KNEE * Math.atanh(Math.min(0.995, Math.abs(B) / B_SAT));
const IcoilMax = 3.5;

// ---------------------------------------------------------------- Hall voltage against field
export class VBPlot extends Plot {
  pad = { l: 40, r: 12, t: 12, b: 24 };
  onPick(x: number) { const B = x / 1000; this.st.set((s) => { s.Bsign = B < 0 ? -1 : 1; s.Icoil = Math.min(IcoilMax, coilFor(B)); }); }
  draw() {
    if (!this.begin()) return;
    const st = this.st, m = st.m, T = st.s.T, I = st.I;
    const Bm = magnetB(IcoilMax) * 1000;
    this.x0 = -Bm; this.x1 = Bm;
    const Bs: number[] = [], Vm: number[] = [], Vh: number[] = [];
    for (let i = 0; i <= 120; i++) { const B = (this.x0 + ((this.x1 - this.x0) * i) / 120) / 1000; const r = reading(m, I, B, T); Bs.push(B * 1000); Vm.push(r.Vmeter * 1000); Vh.push(r.VH * 1000); }
    const pts = st.rows.filter((r) => r.mat === m.short && Math.abs(r.I - I) < 1e-9 && r.T === T);
    const lim = Math.max(1e-3, ...Vm.map(Math.abs), ...Vh.map(Math.abs), ...pts.map((p) => Math.abs(p.V))) * 1.1;
    this.y0 = -lim; this.y1 = lim;
    this.axes('B (mT)', (v) => v.toFixed(0), (v) => fmtMV(v), ticks(this.y0, this.y1, 4));
    this.clip();
    const c = this.ctx;
    c.strokeStyle = PAL.axis; c.beginPath(); c.moveTo(this.X(0) + 0.5, this.pad.t); c.lineTo(this.X(0) + 0.5, this.pad.t + this.ph); c.moveTo(this.pad.l, this.Y(0) + 0.5); c.lineTo(this.pad.l + this.pw, this.Y(0) + 0.5); c.stroke();
    this.path(Bs, Vh, PAL.faint, 1.2, [3, 3]);
    this.path(Bs, Vm, PAL.gold, 1.9);
    for (const p of pts) this.dot(p.B * 1000, p.V, PAL.teal);
    c.restore();
    this.dot(st.B * 1000, st.meterMV, PAL.gold);
    this.tag('— meter   - - Hall alone', this.pad.l + this.pw - 4, this.pad.t + this.ph - 8, PAL.text, 'right');
  }
}

// ---------------------------------------------------------------- Hall voltage against sample current
export class VIPlot extends Plot {
  pad = { l: 40, r: 12, t: 12, b: 24 };
  onPick(x: number) { this.st.set((s) => { s.Isign = x < 0 ? -1 : 1; s.I = Math.min(this.st.m.Imax, Math.abs(x) / 1000); }); }
  draw() {
    if (!this.begin()) return;
    const st = this.st, m = st.m, T = st.s.T, B = st.B;
    this.x0 = -m.Imax * 1000; this.x1 = m.Imax * 1000;
    const Is: number[] = [], Vm: number[] = [];
    for (let i = 0; i <= 80; i++) { const I = (this.x0 + ((this.x1 - this.x0) * i) / 80) / 1000; Is.push(I * 1000); Vm.push(reading(m, I, B, T).Vmeter * 1000); }
    const lim = Math.max(1e-3, ...Vm.map(Math.abs)) * 1.1;
    this.y0 = -lim; this.y1 = lim;
    this.axes('I (mA)', (v) => v.toFixed(0), (v) => fmtMV(v), ticks(this.y0, this.y1, 4));
    this.clip();
    const c = this.ctx;
    c.strokeStyle = PAL.axis; c.beginPath(); c.moveTo(this.X(0) + 0.5, this.pad.t); c.lineTo(this.X(0) + 0.5, this.pad.t + this.ph); c.moveTo(this.pad.l, this.Y(0) + 0.5); c.lineTo(this.pad.l + this.pw, this.Y(0) + 0.5); c.stroke();
    this.path(Is, Vm, PAL.gold, 1.9);
    c.restore();
    this.dot(st.I * 1000, st.meterMV, PAL.gold);
    // put the note in the corner the line does not pass through
    const topFree = Vm[0] < 0;
    this.tag(`at B = ${(B * 1000).toFixed(0)} mT`, this.pad.l + 6, topFree ? this.pad.t + 9 : this.pad.t + this.ph - 9, PAL.text);
  }
}

// ---------------------------------------------------------------- Hall coefficient against temperature
export class RTPlot extends Plot {
  pad = { l: 46, r: 12, t: 12, b: 24 };
  onPick(x: number) { this.st.set((s) => { s.T = Math.round(x); }); }
  draw() {
    if (!this.begin()) return;
    const st = this.st, m = st.m;
    this.x0 = 200; this.x1 = 500;
    const Ts: number[] = [], R: number[] = [];
    for (let T = 200; T <= 500; T += 2) { Ts.push(T); R.push(carriers(m, T).RH * 1e6); }
    const lo = Math.min(0, ...R), hi = Math.max(0, ...R), pad = (hi - lo) * 0.08 || 1;
    this.y0 = lo - pad; this.y1 = hi + pad;
    this.axes('T (K)', (v) => v.toFixed(0), (v) => fmtSig(v), ticks(this.y0, this.y1, 4));
    this.clip();
    const c = this.ctx;
    c.strokeStyle = PAL.axis; c.beginPath(); c.moveTo(this.pad.l, this.Y(0) + 0.5); c.lineTo(this.pad.l + this.pw, this.Y(0) + 0.5); c.stroke();
    this.path(Ts, R, PAL.coral, 1.9);
    c.restore();
    this.dot(st.s.T, carriers(m, st.s.T).RH * 1e6, PAL.gold);
    this.tag('300 K', this.X(300) + 4, this.pad.t + 8, PAL.faint);
    this.vline(300, 'rgba(233,230,221,.18)');
  }
}

// ---------------------------------------------------------------- magnet calibration
export class MagnetPlot extends Plot {
  pad = { l: 40, r: 12, t: 12, b: 24 };
  onPick(x: number) { this.st.set((s) => { s.Icoil = Math.max(0, Math.min(IcoilMax, x)); }); }
  draw() {
    if (!this.begin()) return;
    const st = this.st;
    this.x0 = 0; this.x1 = IcoilMax; this.y0 = 0; this.y1 = 800;
    this.axes('coil current (A)', (v) => v.toFixed(1), (v) => v.toFixed(0), [0, 200, 400, 600, 800]);
    this.clip();
    const xs: number[] = [], ys: number[] = [], lin: number[] = [];
    for (let i = 0; i <= 70; i++) { const I = (IcoilMax * i) / 70; xs.push(I); ys.push(magnetB(I) * 1000); lin.push((B_SAT / I_KNEE) * I * 1000); }
    this.path(xs, lin, PAL.faint, 1, [3, 3]);
    this.path(xs, ys, PAL.blue, 1.9);
    this.ctx.restore();
    this.dot(st.s.Icoil, Math.abs(st.B) * 1000, PAL.gold);
    this.tag('- - without iron saturation', this.pad.l + this.pw - 4, this.pad.t + this.ph - 8, PAL.text, 'right');
  }
}

export function fmtMV(v: number) { const a = Math.abs(v); return (a >= 10 ? v.toFixed(0) : a >= 1 ? v.toFixed(1) : v.toFixed(2)).replace('-', '−'); }
export function fmtSig(v: number) { const a = Math.abs(v); return (a >= 1000 ? (v / 1000).toFixed(1) + 'k' : a >= 10 ? v.toFixed(0) : v.toFixed(1)).replace('-', '−'); }
