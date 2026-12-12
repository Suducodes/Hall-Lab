// One store: the settings on the bench and everything the instruments read from them.
import { byId, reading, magnetB, type Material, type Reading } from '../physics/hall';
import type { Zoom } from '../scene/stage';

export type Tab = 'apparatus' | 'inside' | 'measure';
export type Why = 'op' | 'ui' | 'sample';

export interface UI {
  tab: Tab; zoom: Zoom; mat: string;
  /** magnet coil current, A, and the field direction set by the reversing switch */
  Icoil: number; Bsign: 1 | -1;
  /** sample current magnitude, A, and its direction */
  I: number; Isign: 1 | -1;
  /** sample temperature, K */
  T: number;
  explode: boolean; labels: boolean;
}

export interface Row { mat: string; Icoil: number; B: number; I: number; T: number; V: number; }

/** the millivoltmeter reads to 0.1 mV */
export const RESOLUTION_MV = 0.1;

export class Store {
  s: UI = { tab: 'apparatus', zoom: 'bench', mat: 'nge', Icoil: 2, Bsign: 1, I: 5e-3, Isign: 1, T: 300, explode: false, labels: false };
  m: Material = byId('nge');
  r!: Reading;
  /** recorded readings, as a student writes them in the observation table */
  rows: Row[] = [];
  private ls = new Set<(why: Why) => void>();

  constructor() { this.recompute(); }
  on(f: (why: Why) => void) { this.ls.add(f); }
  emit(why: Why) { for (const f of this.ls) f(why); }

  get B() { return magnetB(this.s.Icoil) * this.s.Bsign; }
  get I() { return this.s.I * this.s.Isign; }

  recompute() { this.r = reading(this.m, this.I, this.B, this.s.T); }

  set(fn: (s: UI) => void, why: Why = 'op') {
    fn(this.s);
    if (why !== 'ui') this.recompute();
    this.emit(why);
  }

  setSample(id: string) {
    this.m = byId(id); this.s.mat = id;
    this.s.I = Math.min(this.s.I, this.m.Imax);
    this.recompute(); this.emit('sample');
  }

  /** the meter reading, rounded to the meter's resolution, in mV */
  get meterMV() { const v = this.r.Vmeter * 1000; return Math.round(v / RESOLUTION_MV) * RESOLUTION_MV; }

  record() {
    this.rows.push({ mat: this.m.short, Icoil: this.s.Icoil, B: this.B, I: this.I, T: this.s.T, V: this.meterMV });
    this.emit('ui');
  }
  clearRows() { this.rows = []; this.emit('ui'); }
}
