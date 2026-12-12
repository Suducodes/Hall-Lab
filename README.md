# Hall Lab

An interactive 3D Hall-effect experiment, modelled on the kit in a college physics lab:
- an electromagnet with a 10 mm gap;
- a germanium Hall probe on a PCB strip;
- a magnet power supply, gaussmeter, constant current source and millivoltmeter, whose displays show the live readings.

**Views:**
- **Bench:** the whole kit.
- **Probe:** zooms to the 10 × 5 × 0.5 mm crystal and opens the magnet.
- **Crystal:** a schematic view. Carriers drift, are pushed sideways by F = q v × B, and pile up on one edge until the Hall field balances them.

**Tabs:**
- **Apparatus:** the kit and the magnet's calibration curve.
- **Inside:** the Lorentz force for one carrier, and R_H against temperature.
- **Measure:** an observation table, V–B and V–I plots, and R_H, n and the offset fitted from your own readings.

**Samples:** n-Ge, p-Ge, n-Si and copper.

**Five self-checking experiments:**
1. Hall coefficient
2. Carrier density
3. Offset removal by field reversal
4. Mobility
5. The temperature at which p-Ge's Hall voltage changes sign

## Physics

Low-field, two-carrier Hall theory with temperature-dependent carriers and mobilities:
- R_H = (p μp² − n μn²) / (q (n μn + p μp)²) and V_H = R_H I B / t;
- n_i ∝ T^{3/2} e^{−Eg/2kT} with Varshni band gaps; mobilities μ ∝ T^−α;
- a contact-misalignment offset, which field reversal removes;
- a saturating magnet calibration, B = 0.75 T × tanh(I / 2.2 A).

`npm run test:physics` runs 39 checks. They cover:
- V_H against −IB/(nqt);
- every sign against an independent Lorentz-force calculation;
- linearity in I and B;
- exact offset cancellation by field reversal;
- n and μ recovered from the readings;
- mass action (np = n_i²);
- the p-Ge sign reversal at p μp² = n μn² (about 367 K);
- magnet saturation;
- finite results from 200 to 600 K.

**Teaching model.** It assumes a Hall scattering factor of 1 and the low-field limit, and leaves out magnetoresistance and self-heating. Parameters are representative and not fitted to any one kit.

## Run

```
npm install
npm run dev            # http://localhost:5215
npm run test:physics
npm run build
```

Deep links: `#apparatus`, `#inside`, `#measure`.
Screenshots: `tools/shot.ps1 -demo bench`, where `bench` can be any of `bench`, `probe`, `open`, `crystal`, `crystal-settled`, `crystal-p`, `measure`, `hot` or `copper`.
