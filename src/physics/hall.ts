// Hall effect in a rectangular sample: low-field, two-carrier theory with temperature-dependent
// carrier densities and mobilities, the contact-misalignment offset every real Hall probe has,
// and the electromagnet's calibration curve. SI units throughout.
//
// Convention (the one used in every textbook formula below):
//   current I along the sample length L, field B through the thickness t, Hall voltage across the width w.
//   E_H = R_H (B × J)        V_H = R_H I B / t
//   The meter's + lead sits on the edge that the vector (B × J) points away from, so the reading IS
//   R_H I B / t: negative for electrons (n-type, metals), positive for holes (p-type).
//
//   Two carriers:  R_H = (p μp² − n μn²) / (q (n μn + p μp)²)     σ = q (n μn + p μp)
//   Hall scattering factor taken as 1, full ionisation, no magnetoresistance (all stated in the Model sheet).

export const Q = 1.602176634e-19;     // C
export const KB_EV = 8.617333262e-5;  // eV/K

export interface Material {
  id: string; name: string; short: string; kind: 'n' | 'p' | 'metal';
  /** net doping |Nd − Na|, m⁻³ (semiconductors) */
  dop: number;
  /** electron and hole mobility at 300 K, m²/(V·s), and their T exponents μ ∝ T^−α */
  mu300: [number, number]; alpha: [number, number];
  /** intrinsic density at 300 K, m⁻³, and the Varshni band gap Eg(T) = E0 − a T²/(T + b) */
  ni300: number; varshni: [number, number, number];
  /** metals: electron density and resistivity ρ(T) = ρ293 (1 + tc (T − 293)) */
  nMetal?: number; rho293?: number; tc?: number;
  /** sample: length L (current), width w (Hall), thickness t (along B), m */
  L: number; w: number; t: number;
  /** misalignment of the two Hall contacts along the current, m: gives the offset voltage */
  misalign: number;
  /** current range of the source, A */
  Imax: number;
  note: string;
}

export const MATERIALS: Material[] = [
  {
    id: 'nge', name: 'n-type germanium', short: 'n-Ge', kind: 'n', dop: 1e21,
    mu300: [0.39, 0.19], alpha: [1.66, 2.33], ni300: 2.4e19, varshni: [0.7437, 4.774e-4, 235],
    L: 10e-3, w: 5e-3, t: 0.5e-3, misalign: 0.08e-3, Imax: 10e-3,
    note: 'The crystal in most college Hall kits: antimony-doped germanium, 10 × 5 × 0.5 mm. Electrons carry the current, so the Hall voltage is negative.',
  },
  {
    id: 'pge', name: 'p-type germanium', short: 'p-Ge', kind: 'p', dop: 1e21,
    mu300: [0.39, 0.19], alpha: [1.66, 2.33], ni300: 2.4e19, varshni: [0.7437, 4.774e-4, 235],
    L: 10e-3, w: 5e-3, t: 0.5e-3, misalign: 0.08e-3, Imax: 10e-3,
    note: 'Gallium-doped germanium. Holes carry the current, so the Hall voltage is positive, until heating creates enough fast electrons to flip its sign.',
  },
  {
    id: 'nsi', name: 'n-type silicon', short: 'n-Si', kind: 'n', dop: 1e21,
    mu300: [0.14, 0.045], alpha: [2.42, 2.2], ni300: 1.0e16, varshni: [1.170, 4.73e-4, 636],
    L: 10e-3, w: 5e-3, t: 0.5e-3, misalign: 0.08e-3, Imax: 10e-3,
    note: 'Phosphorus-doped silicon: the material of the Hall sensors in phones and cars. Lower mobility than germanium, and its wide band gap keeps it extrinsic when hot.',
  },
  {
    id: 'cu', name: 'copper foil', short: 'Copper', kind: 'metal', dop: 0,
    mu300: [0, 0], alpha: [0, 0], ni300: 0, varshni: [0, 0, 1],
    nMetal: 8.47e28, rho293: 1.68e-8, tc: 0.00393,
    L: 10e-3, w: 5e-3, t: 0.1e-3, misalign: 0.002e-3, Imax: 10e-3,
    note: 'A metal has about ten million times more free electrons than doped germanium, so each one drifts far slower and the Hall voltage is only nanovolts.',
  },
];
export const byId = (id: string) => MATERIALS.find((m) => m.id === id)!;

export const bandGap = (m: Material, T: number) => m.varshni[0] - (m.varshni[1] * T * T) / (T + m.varshni[2]);

/** intrinsic density n_i ∝ T^{3/2} exp(−Eg/2kT), anchored at its 300 K value */
export function intrinsic(m: Material, T: number): number {
  if (m.kind === 'metal') return 0;
  const e300 = bandGap(m, 300) / (2 * KB_EV * 300), eT = bandGap(m, T) / (2 * KB_EV * T);
  return m.ni300 * (T / 300) ** 1.5 * Math.exp(e300 - eT);
}

export interface Carriers { n: number; p: number; ni: number; mun: number; mup: number; sigma: number; RH: number; }

export function carriers(m: Material, T: number): Carriers {
  if (m.kind === 'metal') {
    const n = m.nMetal!, rho = m.rho293! * (1 + m.tc! * (T - 293));
    const mun = 1 / (n * Q * rho);
    return { n, p: 0, ni: 0, mun, mup: 0, sigma: 1 / rho, RH: -1 / (n * Q) };
  }
  const ni = intrinsic(m, T);
  // charge neutrality with full ionisation: majority = N/2 + √((N/2)² + ni²), minority = ni²/majority
  const maj = m.dop / 2 + Math.sqrt((m.dop / 2) ** 2 + ni * ni), min = (ni * ni) / maj;
  const n = m.kind === 'n' ? maj : min, p = m.kind === 'n' ? min : maj;
  const mun = m.mu300[0] * (T / 300) ** -m.alpha[0], mup = m.mu300[1] * (T / 300) ** -m.alpha[1];
  const s = n * mun + p * mup;
  return { n, p, ni, mun, mup, sigma: Q * s, RH: (p * mup * mup - n * mun * mun) / (Q * s * s) };
}

/** Electromagnet calibration: B rises with coil current and saturates as the iron does. */
export const B_SAT = 0.75, I_KNEE = 2.2;      // tesla, ampere
export const magnetB = (Icoil: number) => B_SAT * Math.tanh(Icoil / I_KNEE);

export interface Reading {
  c: Carriers;
  /** Hall voltage alone, and what the meter shows (Hall + misalignment offset), V */
  VH: number; Voff: number; Vmeter: number;
  /** voltage along the sample between the current contacts, V */
  Vx: number;
  /** Hall field, drift speeds, Hall angle */
  EH: number; vn: number; vp: number; hallAngle: number;
  /** what a student derives from the readings */
  nHall: number; muHall: number; rho: number;
}

/** Everything the instruments read for sample current I (A), field B (T, signed), temperature T (K). */
export function reading(m: Material, I: number, B: number, T: number): Reading {
  const c = carriers(m, T);
  const A = m.w * m.t;
  const J = I / A, Ex = J / c.sigma;
  const VH = (c.RH * I * B) / m.t;
  // the two Hall contacts are not exactly opposite: they pick up a slice of the voltage along the bar
  const Voff = Ex * m.misalign;
  return {
    c, VH, Voff, Vmeter: VH + Voff, Vx: Ex * m.L,
    EH: c.RH * J * B,
    vn: c.mun * Ex, vp: c.mup * Ex,
    hallAngle: Math.atan(c.RH * c.sigma * B),
    nHall: 1 / (Q * Math.abs(c.RH)), muHall: Math.abs(c.RH) * c.sigma, rho: 1 / c.sigma,
  };
}

/** Temperature (K) in [Tlo, Thi] where R_H changes sign, or null. */
export function signReversal(m: Material, Tlo = 200, Thi = 600): number | null {
  const f = (T: number) => carriers(m, T).RH;
  let a = Tlo, b = Thi;
  if (Math.sign(f(a)) === Math.sign(f(b))) return null;
  for (let i = 0; i < 80; i++) { const mid = (a + b) / 2; if (Math.sign(f(mid)) === Math.sign(f(a))) a = mid; else b = mid; }
  return (a + b) / 2;
}

// ---------------------------------------------------------------- vectors for the sign check
export type V3 = [number, number, number];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Lorentz force direction on a carrier of charge sign s drifting with the current (holes) or against it (electrons). */
export function lorentzDir(s: 1 | -1, Jdir: V3, Bdir: V3): V3 {
  const v: V3 = Jdir.map((x) => x * s) as V3;      // electrons (s = −1) move against J
  return cross(v, Bdir).map((x) => x * s) as V3;   // F = q v × B
}
