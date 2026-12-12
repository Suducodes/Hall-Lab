// Checks the Hall physics against textbook results. Run: npm run test:physics
import { MATERIALS, byId, carriers, reading, magnetB, intrinsic, signReversal, lorentzDir, cross, Q, type V3 } from '../src/physics/hall';

let fails = 0, n = 0;
const ok = (name: string, cond: boolean, detail = '') => { n++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); if (!cond) fails++; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const T0 = 300;

// 1. magnitude: extrinsic n-Ge, V_H = −I B/(n q t)
{
  const m = byId('nge'), r = reading(m, 5e-3, 0.3, T0);
  const ideal = -(5e-3 * 0.3) / (m.dop * Q * m.t);
  ok('n-Ge: V_H = −IB/(nqt) at 5 mA, 0.3 T', rel(r.VH, ideal) < 0.01, `${(r.VH * 1e3).toFixed(2)} mV vs ${(ideal * 1e3).toFixed(2)} mV`);
  ok('n-Ge: V_H in the tens of mV, as in a college kit', Math.abs(r.VH) > 5e-3 && Math.abs(r.VH) < 60e-3);
  ok('n-Ge: resistivity ≈ 1.6 Ω·cm', rel(r.rho * 100, 1 / (m.dop * Q * m.mu300[0]) * 100) < 0.01, `${(r.rho * 100).toFixed(2)} Ω·cm`);
}

// 2. signs: n-type and metals negative, p-type positive
ok('R_H < 0 for n-Ge', carriers(byId('nge'), T0).RH < 0);
ok('R_H < 0 for n-Si', carriers(byId('nsi'), T0).RH < 0);
ok('R_H > 0 for p-Ge', carriers(byId('pge'), T0).RH > 0);
ok('R_H = −1/(nq) for copper', rel(carriers(byId('cu'), T0).RH, -1 / (8.47e28 * Q)) < 1e-12);
{
  const v = reading(byId('cu'), 5e-3, 0.3, T0).VH;
  ok('copper: V_H is nanovolts', Math.abs(v) > 1e-10 && Math.abs(v) < 1e-8, `${(v * 1e9).toFixed(2)} nV`);
}

// 3. the meter's sign convention agrees with the Lorentz force, derived independently
//    J along +x, B along +z: B × J points along +y, so the + lead sits on the −y edge.
for (const [label, s] of [['electrons', -1], ['holes', 1]] as const) {
  const J: V3 = [1, 0, 0], B: V3 = [0, 0, 1];
  const F = lorentzDir(s, J, B);                  // where the carriers pile up
  const plusLead = cross(B, J).map((x) => -x);    // the edge (B × J) points away from
  const pileOnPlus = Math.sign(F[1]) === Math.sign(plusLead[1]);
  // carriers of sign s on the + lead make the reading take sign s
  const readingSign = pileOnPlus ? s : -s;
  const RHsign = s;                                // R_H sign for a single carrier type
  ok(`Lorentz force on ${label} gives the same sign as R_H`, readingSign === RHsign, `force toward ${F[1] > 0 ? '+y' : '−y'}`);
}
ok('electrons and holes are pushed to the same edge', lorentzDir(-1, [1, 0, 0], [0, 0, 1])[1] === lorentzDir(1, [1, 0, 0], [0, 0, 1])[1]);

// 4. linear in I and B; reversing either flips V_H
{
  const m = byId('nge');
  const a = reading(m, 4e-3, 0.2, T0).VH, b = reading(m, 8e-3, 0.2, T0).VH, c = reading(m, 4e-3, 0.4, T0).VH;
  ok('V_H ∝ I', rel(b, 2 * a) < 1e-12);
  ok('V_H ∝ B', rel(c, 2 * a) < 1e-12);
  ok('reversing B flips V_H', rel(reading(m, 4e-3, -0.2, T0).VH, -a) < 1e-12);
}

// 5. the misalignment offset: present, ∝ I, independent of B, removed by reversing B
{
  const m = byId('nge');
  const p = reading(m, 5e-3, 0.3, T0), q = reading(m, 5e-3, -0.3, T0);
  ok('offset is a few mV, as on real probes', p.Voff > 0.5e-3 && p.Voff < 6e-3, `${(p.Voff * 1e3).toFixed(2)} mV`);
  ok('(V(+B) − V(−B))/2 = V_H exactly', rel((p.Vmeter - q.Vmeter) / 2, p.VH) < 1e-12);
  ok('(V(+B) + V(−B))/2 = offset', rel((p.Vmeter + q.Vmeter) / 2, p.Voff) < 1e-12);
  ok('at B = 0 the meter shows only the offset', reading(m, 5e-3, 0, T0).Vmeter === reading(m, 5e-3, 0, T0).Voff);
}

// 6. what a student derives: n = 1/(q|R_H|), μ = |R_H| σ
{
  const m = byId('nge'), r = reading(m, 5e-3, 0.3, T0);
  ok('n from R_H equals the doping (extrinsic)', rel(r.nHall, m.dop) < 0.01, `${(r.nHall / 1e6).toExponential(3)} cm⁻³`);
  ok('Hall mobility equals μn (extrinsic)', rel(r.muHall, m.mu300[0]) < 0.01, `${(r.muHall * 1e4).toFixed(0)} cm²/Vs`);
  ok('tan(Hall angle) = μB', rel(Math.tan(Math.abs(r.hallAngle)), m.mu300[0] * 0.3) < 0.01);
  ok('E_H = v_d B', rel(Math.abs(r.EH), r.vn * 0.3) < 0.01);
  ok('|V_H| = E_H w', rel(Math.abs(r.VH), Math.abs(r.EH) * m.w) < 1e-12);
}

// 7. two-carrier formula reduces to −1/(nq) when holes vanish
{
  const c = carriers(byId('nge'), 250);
  ok('R_H → −1/(nq) when p ≪ n', rel(c.RH, -1 / (c.n * Q)) < 0.01);
  ok('n·p = n_i² (mass action)', rel(c.n * c.p, c.ni * c.ni) < 1e-9);
}

// 8. temperature: n_i rises steeply; p-Ge reverses sign; n-Ge never does
{
  const m = byId('pge');
  let mono = true; for (let T = 210; T <= 600; T += 10) if (intrinsic(m, T) <= intrinsic(m, T - 10)) mono = false;
  ok('n_i rises with temperature', mono);
  ok('Ge n_i(300 K) ≈ 2.4×10¹³ cm⁻³', rel(intrinsic(m, 300), 2.4e19) < 1e-9);
  const Tr = signReversal(m);
  ok('p-Ge: R_H changes sign between 300 K and 450 K', Tr !== null && Tr > 300 && Tr < 450, `${Tr?.toFixed(1)} K`);
  if (Tr) {
    const c = carriers(m, Tr);
    ok('at the reversal p μp² = n μn²', rel(c.p * c.mup ** 2, c.n * c.mun ** 2) < 1e-6);
  }
  ok('n-Ge never reverses', signReversal(byId('nge')) === null);
  ok('n-Si stays extrinsic to 450 K', rel(carriers(byId('nsi'), 450).n, 1e21) < 0.02, `n/N_d = ${(carriers(byId('nsi'), 450).n / 1e21).toFixed(4)}`);
  ok('Si has over 100× fewer intrinsic carriers than Ge at 400 K (wider gap)', intrinsic(byId('nsi'), 400) * 100 < intrinsic(byId('nge'), 400), `Ge/Si = ${(intrinsic(byId('nge'), 400) / intrinsic(byId('nsi'), 400)).toFixed(0)}`);
}

// 9. electromagnet: rises, then saturates
{
  let mono = true; for (let i = 0.1; i <= 4; i += 0.1) if (magnetB(i) <= magnetB(i - 0.1)) mono = false;
  ok('B rises with coil current', mono);
  const s0 = (magnetB(0.05) - magnetB(0)) / 0.05, s3 = (magnetB(3.05) - magnetB(3)) / 0.05;
  ok('the iron saturates (slope at 3 A < 40 % of slope at 0)', s3 < 0.4 * s0, `${(s3 / s0 * 100).toFixed(0)} %`);
  ok('about 0.6 T at 3 A', magnetB(3) > 0.5 && magnetB(3) < 0.7, `${magnetB(3).toFixed(3)} T`);
}

// 10. every sample at every temperature: finite, conductive
for (const m of MATERIALS) {
  let good = true;
  for (let T = 200; T <= 600; T += 25) { const c = carriers(m, T); if (!(c.sigma > 0 && Number.isFinite(c.RH))) good = false; }
  ok(`${m.short}: finite results from 200 K to 600 K`, good);
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
