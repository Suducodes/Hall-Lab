export function buildModel(root: HTMLElement, close: () => void) {
  root.innerHTML = `
    <button class="x" aria-label="Close">✕</button>
    <div class="brand-row"><span>What is being computed</span></div>
    <h3>The model behind every number</h3>
    <p class="blurb">The meters, plots, narration and the carriers in the crystal view all come from the same few formulas below. Thirty-nine automated tests check them, including every sign against an independent Lorentz-force calculation.</p>
    <div class="cols">
      <div>
        <h4>Hall voltage</h4>
        <span class="eq">F = q (v × B)<br>E<sub>H</sub> = R<sub>H</sub> (B × J)<br>V<sub>H</sub> = R<sub>H</sub> I B / t</span>
        <p>Current I along the 10 mm length, field B through the 0.5 mm thickness t, Hall voltage across the 5 mm width. The meter's + lead is the contact that B × J points away from, so the reading is negative for electrons and positive for holes.</p>
        <span class="eq">n = 1 / (q |R<sub>H</sub>|)<br>ρ = V<sub>x</sub> w t / (I L)<br>μ = |R<sub>H</sub>| / ρ</span>
      </div>
      <div>
        <h4>Two carriers and temperature</h4>
        <span class="eq">R<sub>H</sub> = (p μp² − n μn²) / (q (n μn + p μp)²)<br>n p = n<sub>i</sub>²,  n<sub>i</sub> ∝ T<sup>3/2</sup> e<sup>−Eg/2kT</sup><br>μ ∝ T<sup>−α</sup></span>
        <p>Full ionisation of the dopants, Varshni band gaps, lattice-scattering mobilities (Ge: α = 1.66 for electrons, 2.33 for holes). In p-Ge the fast electrons outweigh the holes once p μp² &lt; n μn², about 367 K here.</p>
      </div>
      <div>
        <h4>The kit</h4>
        <p><b>Offset.</b> The two Hall contacts are 0.08 mm out of line, so they also pick up E<sub>x</sub> × 0.08 mm of the voltage along the bar. It does not change sign with B, so (V₊ − V₋)/2 removes it.</p>
        <p><b>Magnet.</b> B = 0.75 T × tanh(I<sub>coil</sub> / 2.2 A): linear at first, then the iron saturates. The millivoltmeter reads to 0.1 mV.</p>
        <p><b>Crystal view.</b> The build-up of edge charge really takes picoseconds and is slowed down for the eye; the sideways bend is exaggerated ×4.</p>
      </div>
    </div>
    <p class="limits"><b>Teaching model.</b> Hall scattering factor taken as 1, low-field limit (μB ≪ 1), no magnetoresistance, no self-heating of the crystal, uniform field in the gap. Doping 10¹⁵ cm⁻³ for the semiconductors. Representative values, not fitted to any one kit.</p>`;
  root.querySelector('.x')!.addEventListener('click', close);
}
