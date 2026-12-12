// Left panel and the bottom-left readout with live narration.
import { type Store, type Tab, RESOLUTION_MV } from '../engine/store';
import { MATERIALS, magnetB, signReversal } from '../physics/hall';

interface SliderSpec { id: string; label: string; sub?: string; lo: number; hi: () => number; get: () => number; set: (v: number) => void; fmt: (v: number) => string; snap?: (v: number) => number; cls?: string; }

const sci = (v: number, unit: string) => {
  const e = Math.floor(Math.log10(Math.abs(v)));
  return `${(v / 10 ** e).toFixed(2)} × 10<sup>${e}</sup> ${unit}`;
};
export const fmtV = (V: number) => {
  const a = Math.abs(V), s = V < 0 ? '−' : '';
  if (a >= 1e-3) return `${s}${(a * 1e3).toFixed(2)} mV`;
  if (a >= 1e-6) return `${s}${(a * 1e6).toFixed(2)} µV`;
  return `${s}${(a * 1e9).toFixed(2)} nV`;
};
const fmtSpeed = (v: number) => (v >= 1 ? `${v.toFixed(1)} m/s` : v >= 1e-3 ? `${(v * 1e3).toFixed(1)} mm/s` : `${(v * 1e6).toFixed(1)} µm/s`);

export class Panel {
  private sliders: { spec: SliderSpec; el: HTMLInputElement; out: HTMLElement }[] = [];
  constructor(private root: HTMLElement, private st: Store) {
    st.on(() => this.refresh());
  }

  build(tab: Tab) {
    this.sliders = []; this.root.innerHTML = '';
    const st = this.st;
    const g0 = this.grp('Sample');
    const c = document.createElement('div'); c.className = 'chips';
    c.innerHTML = MATERIALS.map((m) => `<button class="chip" data-m="${m.id}">${m.short}</button>`).join('');
    c.addEventListener('click', (e) => { const id = (e.target as HTMLElement).closest('button')?.dataset.m; if (id) st.setSample(id); });
    g0.appendChild(c);

    const g1 = this.grp('Magnet');
    this.slider(g1, { id: 's-coil', label: 'Coil current', lo: 0, hi: () => 3.5, get: () => st.s.Icoil, set: (v) => st.set((s) => { s.Icoil = v; }), fmt: (v) => `${v.toFixed(2)} A → ${(magnetB(v) * 1000).toFixed(0)} mT`, snap: (v) => Math.round(v * 20) / 20, cls: 'blue' });
    g1.querySelector('h4')!.appendChild(this.flip('b-flip', 'Reverse the field', () => st.set((s) => { s.Bsign = s.Bsign > 0 ? -1 : 1; })));

    const g2 = this.grp('Crystal');
    this.slider(g2, { id: 's-i', label: 'Sample current', lo: 0, hi: () => st.m.Imax, get: () => st.s.I, set: (v) => st.set((s) => { s.I = v; }), fmt: (v) => `${(v * 1000).toFixed(2)} mA`, snap: (v) => Math.round(v * 1e4) / 1e4 });
    g2.querySelector('h4')!.appendChild(this.flip('i-flip', 'Reverse the current', () => st.set((s) => { s.Isign = s.Isign > 0 ? -1 : 1; })));
    this.slider(g2, { id: 's-t', label: 'Temperature', lo: 200, hi: () => 500, get: () => st.s.T, set: (v) => st.set((s) => { s.T = v; }), fmt: (v) => `${v.toFixed(0)} K · ${(v - 273.15).toFixed(0)} °C`, snap: (v) => Math.round(v), cls: 'coral' });

    if (tab === 'measure') {
      const g3 = this.grp('Observation table');
      const row = document.createElement('div'); row.className = 'row2';
      row.innerHTML = '<button class="btn" id="rec">Record reading</button><button class="btn ghost" id="clr">Clear</button>';
      row.querySelector('#rec')!.addEventListener('click', () => st.record());
      row.querySelector('#clr')!.addEventListener('click', () => st.clearRows());
      g3.appendChild(row);
      const tbl = document.createElement('div'); tbl.className = 'obs'; tbl.id = 'obs'; g3.appendChild(tbl);
    }
    this.refresh();
  }

  private grp(title: string, extra = '') {
    const g = document.createElement('section'); g.className = 'grp';
    g.innerHTML = `<h4><span>${title}</span>${extra}</h4>`;
    this.root.appendChild(g); return g;
  }
  private flip(id: string, text: string, fn: () => void) {
    const b = document.createElement('button'); b.className = 'btn flip'; b.id = id;
    b.title = text; b.setAttribute('aria-label', text);
    b.innerHTML = `<svg viewBox="0 0 16 16"><path d="M3 5h9l-2.5-2.5M13 11H4l2.5 2.5"/></svg><span>Reverse</span><b></b>`;
    b.addEventListener('click', fn);
    return b;
  }
  private slider(parent: HTMLElement, spec: SliderSpec) {
    const row = document.createElement('div'); row.className = `ctl ${spec.cls ?? ''}`;
    row.innerHTML = `<label for="${spec.id}"><span>${spec.label}${spec.sub ? `<small>${spec.sub}</small>` : ''}</span><output></output></label><input id="${spec.id}" type="range" min="0" max="1000" step="1">`;
    parent.appendChild(row);
    const el = row.querySelector('input')!, out = row.querySelector('output')!;
    el.addEventListener('input', () => {
      let v = spec.lo + (+el.value / 1000) * (spec.hi() - spec.lo);
      if (spec.snap) v = spec.snap(v);
      spec.set(v); out.textContent = spec.fmt(spec.get());
    });
    this.sliders.push({ spec, el, out });
  }

  refresh() {
    const st = this.st;
    for (const { spec, el, out } of this.sliders) {
      const u = (spec.get() - spec.lo) / (spec.hi() - spec.lo);
      if (document.activeElement !== el) el.value = String(Math.round(Math.max(0, Math.min(1, u)) * 1000));
      out.textContent = spec.fmt(spec.get());
    }
    this.root.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === st.m.id));
    const bf = this.root.querySelector('#b-flip b'); if (bf) bf.textContent = st.s.Bsign > 0 ? '+B' : '−B';
    const ifl = this.root.querySelector('#i-flip b'); if (ifl) ifl.textContent = st.s.Isign > 0 ? '+I' : '−I';
    const obs = this.root.querySelector('#obs');
    if (obs) {
      obs.innerHTML = st.rows.length
        ? `<table><thead><tr><th>#</th><th>B (mT)</th><th>I (mA)</th><th>V (mV)</th></tr></thead><tbody>${st.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${(r.B * 1000).toFixed(0)}</td><td>${(r.I * 1000).toFixed(2)}</td><td>${r.V.toFixed(1)}</td></tr>`).join('')}</tbody></table>`
        : '<p class="dev-note">Set a field, then Record.</p>';
    }
  }
}

// ---------------------------------------------------------------- readout + narration
export class Readout {
  constructor(private st: Store) {}
  update() {
    const st = this.st, r = st.r, m = st.m, c = r.c;
    document.getElementById('ro-v')!.textContent = `${st.meterMV.toFixed(1).replace('-', '−')} mV`;
    const pill = document.getElementById('kind')!;
    const sign = c.RH < 0 ? 'neg' : 'pos';
    pill.dataset.k = sign;
    pill.textContent = m.kind === 'metal' ? 'metal · electrons' : Math.abs(c.n - c.p) / (c.n + c.p) < 0.5 ? 'both carriers' : c.n > c.p ? 'n-type · electrons' : 'p-type · holes';
    document.getElementById('ro-grid')!.innerHTML = `
      <dt>Field B</dt><dd>${(st.B * 1000).toFixed(0)} mT</dd>
      <dt>Sample current I</dt><dd>${(st.I * 1000).toFixed(2)} mA</dd>
      <dt>Hall voltage</dt><dd>${fmtV(r.VH)}</dd>
      <dt>Contact offset</dt><dd>${fmtV(r.Voff)}</dd>${st.s.tab === 'measure' ? `
      <dt>Along the bar V<sub>x</sub></dt><dd>${fmtV(r.Vx)}</dd>` : ''}`;
    document.getElementById('story')!.innerHTML = this.narrate();
    document.getElementById('brand-meta')!.textContent = `B ${(st.B * 1000).toFixed(0)} mT · I ${(st.I * 1000).toFixed(2)} mA · V ${st.meterMV.toFixed(1)} mV · T ${st.s.T.toFixed(0)} K`.replace(/-/g, '−');
    document.getElementById('brand-dev')!.textContent = `${m.name} · ${(m.L * 1e3).toFixed(0)} × ${(m.w * 1e3).toFixed(0)} × ${(m.t * 1e3).toFixed(1)} mm`;
  }

  private narrate(): string {
    const st = this.st, r = st.r, m = st.m, c = r.c;
    const edge = st.I * st.B > 0 ? 'top' : 'bottom';
    if (st.I === 0) return 'No current, so nothing drifts and there is no Hall voltage.';
    if (st.B === 0) return `No field: the meter shows only the contact offset, <b>${fmtV(r.Voff)}</b>.`;
    if (m.kind === 'metal') return `Copper's electrons drift only <b>${fmtSpeed(r.vn)}</b>, so V<sub>H</sub> is just <b>${fmtV(r.VH)}</b>: too small for this meter.`;
    const Tr = signReversal(m);
    if (Math.abs(c.n - c.p) / (c.n + c.p) < 0.5 || (Tr && Math.abs(st.s.T - Tr) < 25)) {
      return `Hot crystal: electrons and holes both conduct and partly cancel. R<sub>H</sub> = <b>${(c.RH * 1e6).toFixed(0)} cm³/C</b>${Tr ? `, zero at ${Tr.toFixed(0)} K` : ''}.`;
    }
    const e = c.n > c.p;
    return `${e ? '<span class="e">Electrons</span>' : '<span class="h">Holes</span>'} drift at <b>${fmtSpeed(e ? r.vn : r.vp)}</b> and are pushed to the <b>${edge}</b> edge until the Hall field balances them.`;
  }
}
