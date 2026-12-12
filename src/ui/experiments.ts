// Five experiments from the standard Hall-effect lab. Each asks for a number read off the
// instruments and checks it against the model.
import type { Store, Tab } from '../engine/store';
import { byId, carriers, reading, magnetB, signReversal } from '../physics/hall';

interface Task { id: string; tab: Tab; title: string; body: string; tip: string; learn: string; unit: string; answer: () => number; tol: number; enter?: () => void; }

export class Experiments {
  done = new Set<string>();
  active: string | null = null;
  tasks: Task[];
  onTab: (t: Tab) => void = () => {};
  private list = document.getElementById('task-list')!;
  private panel = document.getElementById('tasks')!;

  constructor(private st: Store) {
    const nge = () => byId('nge');
    const setup = (mat: string, I: number, coil: number, T = 300) => { st.setSample(mat); st.set((s) => { s.I = I; s.Isign = 1; s.Icoil = coil; s.Bsign = 1; s.T = T; }); };
    this.tasks = [
      {
        id: 'rh', tab: 'measure', title: 'Find the Hall coefficient',
        body: 'n-Ge, 5 mA. Record the meter at several fields, plot V against B and take the slope. Then R<sub>H</sub> = slope × t / I, with t = 0.5 mm. Give it with its sign.',
        tip: 'The slope of the V–B line ignores the offset. Watch the units: 1 m³/C = 10⁶ cm³/C.', unit: 'cm³/C',
        learn: 'A negative R<sub>H</sub> means the current is carried by negative charges: electrons.',
        enter: () => setup('nge', 5e-3, 1.5),
        answer: () => carriers(nge(), 300).RH * 1e6, tol: 0.05,
      },
      {
        id: 'n', tab: 'measure', title: 'Count the carriers',
        body: 'From your Hall coefficient, how many charge carriers are there in each cubic centimetre of n-Ge? n = 1 / (q |R<sub>H</sub>|).',
        tip: 'q = 1.602 × 10⁻¹⁹ C. Type numbers like 1.2e15.', unit: 'cm⁻³',
        learn: 'About 10¹⁵ per cm³: one free electron for every ten million germanium atoms, all from the doping.',
        enter: () => setup('nge', 5e-3, 1.5),
        answer: () => reading(nge(), 5e-3, 0.3, 300).nHall / 1e6, tol: 0.05,
      },
      {
        id: 'offset', tab: 'measure', title: 'Remove the contact offset',
        body: 'n-Ge, 5 mA, coil current 2.00 A. Read the meter, reverse the field and read it again. The Hall voltage is half the difference: V<sub>H</sub> = (V₊ − V₋)/2.',
        tip: 'The offset does not change sign with B, so it cancels in the difference.', unit: 'mV',
        learn: 'Real Hall contacts are never exactly opposite. Reversing B (and I) and averaging is how every lab removes the offset.',
        enter: () => setup('nge', 5e-3, 2),
        answer: () => reading(nge(), 5e-3, magnetB(2), 300).VH * 1e3, tol: 0.02,
      },
      {
        id: 'mu', tab: 'measure', title: 'Measure the mobility',
        body: 'n-Ge at 300 K. From the voltage along the bar, ρ = V<sub>x</sub> w t / (I L) with L = 10 mm, w = 5 mm, t = 0.5 mm. Then μ = |R<sub>H</sub>| / ρ.',
        tip: 'The readout shows the voltage along the bar. Give μ in cm²/(V·s).', unit: 'cm²/Vs',
        learn: 'About 3900 cm²/(V·s): electrons in germanium are three times more mobile than in silicon, which is why the first transistors were germanium.',
        enter: () => setup('nge', 5e-3, 1.5),
        answer: () => reading(nge(), 5e-3, 0.3, 300).muHall * 1e4, tol: 0.06,
      },
      {
        id: 'rev', tab: 'inside', title: 'Watch p-Ge change sign',
        body: 'p-Ge. Raise the temperature in steps. At each step read the meter, reverse the field, read again, and halve the difference. At what temperature does the Hall voltage pass through zero?',
        tip: 'The raw meter reading crosses zero about 8 K too late, because the contact offset is still in it. The R<sub>H</sub>–T plot shows the true curve.', unit: 'K',
        learn: 'Heat makes electron–hole pairs. Electrons are about twice as mobile, so they outweigh the holes long before they outnumber them.',
        enter: () => setup('pge', 5e-3, 2, 330),
        answer: () => signReversal(byId('pge')) ?? NaN, tol: 5 / 367,
      },
    ];
    document.getElementById('btn-tasks')!.addEventListener('click', () => this.toggle());
    document.getElementById('tasks-close')!.addEventListener('click', () => this.toggle(false));
    this.render();
  }

  toggle(open = !this.panel.classList.contains('open')) {
    this.panel.classList.toggle('open', open);
    document.getElementById('btn-tasks')!.classList.toggle('on', open);
  }

  activate(id: string) {
    this.active = this.active === id ? null : id;
    const t = this.tasks.find((x) => x.id === this.active);
    if (t) { this.onTab(t.tab); t.enter?.(); }
    this.render();
  }

  check(id: string, raw: string): boolean {
    const t = this.tasks.find((x) => x.id === id)!;
    const v = parseFloat(raw.replace(/,/g, '').replace('−', '-').replace(/×\s*10\^?/, 'e'));
    const a = t.answer();
    const ok = Number.isFinite(v) && Math.sign(v) === Math.sign(a) && Math.abs(v - a) <= t.tol * Math.abs(a);
    if (ok) { this.done.add(id); toast(t.title, `${t.learn} (model: ${fmtAns(a)} ${t.unit})`); this.render(); }
    return ok;
  }

  private render() {
    this.list.innerHTML = this.tasks.map((t, i) => `
      <li class="task ${this.done.has(t.id) ? 'done' : ''} ${this.active === t.id ? 'active' : ''}" data-id="${t.id}">
        <button class="task-h"><span class="tk-mode">${i + 1} · ${t.tab}</span><span class="tk-title">${t.title}</span><span class="tk-check"></span></button>
        <div class="task-b"><p>${t.body}</p>
          <div class="ask"><input inputmode="decimal" placeholder="${t.unit}"><span>${t.unit}</span><button class="btn">Check</button></div>
          <p class="tip">${t.tip}</p><p class="learn">${t.learn}</p></div>
      </li>`).join('');
    this.list.querySelectorAll<HTMLElement>('.task').forEach((li) => {
      const id = li.dataset.id!, inp = li.querySelector('input')!;
      li.querySelector('.task-h')!.addEventListener('click', () => this.activate(id));
      const go = () => { if (!this.check(id, inp.value)) { inp.classList.add('bad'); setTimeout(() => inp.classList.remove('bad'), 900); } };
      li.querySelector('.ask .btn')!.addEventListener('click', go);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
    document.getElementById('task-count')!.textContent = `${this.done.size}/${this.tasks.length}`;
  }
}

const fmtAns = (a: number) => (Math.abs(a) >= 1e5 ? a.toExponential(2) : Math.abs(a) >= 100 ? a.toFixed(0) : a.toFixed(1));

export function toast(title: string, body: string) {
  const el = document.getElementById('toast')!;
  el.innerHTML = `<b>${title}</b><span>${body}</span>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
