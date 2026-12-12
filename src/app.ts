import * as THREE from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { Stage, POSES, type Zoom } from './scene/stage';
import { Bench, CRYSTAL } from './scene/bench';
import { Crystal } from './scene/crystal';
import { Store, type Tab, RESOLUTION_MV } from './engine/store';
import { Panel, Readout } from './ui/panel';
import { VBPlot, VIPlot, RTPlot, MagnetPlot } from './ui/plots';
import { Experiments } from './ui/experiments';
import { buildModel } from './ui/model';
import { B_SAT, Q } from './physics/hall';

const TAB_NAME: Record<Tab, string> = { apparatus: 'Apparatus', inside: 'Inside', measure: 'Measure' };
const TABS: Tab[] = ['apparatus', 'inside', 'measure'];

export class App {
  stage = new Stage(document.getElementById('stage')!);
  bench = new Bench();
  crystal = new Crystal();
  st = new Store();
  panel = new Panel(document.getElementById('controls')!, this.st);
  readout = new Readout(this.st);
  exps = new Experiments(this.st);
  plots: { vb: VBPlot; vi: VIPlot; rt: RTPlot; magnet: MagnetPlot };
  frozen = false;
  private dirty = true;
  private pointer: { x: number; y: number } | null = null;

  constructor() {
    this.stage.bench.add(this.bench.root);
    this.stage.crystal.add(this.crystal.root);
    this.stage.pickables = [this.bench.root, this.crystal.root];
    const $ = (id: string) => document.getElementById(id)!;
    this.plots = { vb: new VBPlot($('p-vb'), this.st), vi: new VIPlot($('p-vi'), this.st), rt: new RTPlot($('p-rt'), this.st), magnet: new MagnetPlot($('p-magnet'), this.st) };
    this.exps.onTab = (t) => this.setTab(t);
    this.st.on(() => { this.dirty = true; this.stage.wake(); });

    document.querySelectorAll<HTMLElement>('.tabs button').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab as Tab)));
    // scoped to the toolbar: <body> also carries data-zoom, and must never act as a zoom button
    document.querySelectorAll<HTMLElement>('.seg-zoom [data-zoom]').forEach((b) => b.addEventListener('click', () => this.setZoom(b.dataset.zoom as Zoom)));
    $('btn-explode').addEventListener('click', () => this.st.set((s) => { s.explode = !s.explode; }, 'ui'));
    $('btn-labels').addEventListener('click', () => this.st.set((s) => { s.labels = !s.labels; }, 'ui'));
    $('btn-reset').addEventListener('click', () => this.stage.fly(POSES[this.st.s.zoom], 1.0));
    const model = $('model'), closeModel = () => { model.classList.remove('open'); $('btn-model').classList.remove('on'); };
    buildModel($('model-in'), closeModel);
    $('btn-model').addEventListener('click', () => { model.classList.add('open'); $('btn-model').classList.add('on'); });
    model.addEventListener('click', (e) => { if (e.target === model) closeModel(); });
    const cv = this.stage.renderer.domElement;
    cv.addEventListener('pointermove', (e) => { this.pointer = { x: e.clientX, y: e.clientY }; this.stage.wake(0.3); });
    cv.addEventListener('pointerleave', () => { this.pointer = null; this.stage.wake(0.3); });
    this.bindViewing();
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
      if (e.key === '1' || e.key === '2' || e.key === '3') this.setTab(TABS[+e.key - 1]);
      else if (e.key === 'e' || e.key === 'E') $('btn-explode').click();
      else if (e.key === 'Escape') closeModel();
    });

    // open on the whole bench; the tabs change the panels, not the view
    const hash = location.hash.slice(1) as Tab;
    this.setZoom('bench', false);
    this.setTab(TABS.includes(hash) ? hash : 'apparatus');
    this.bindPanels();
    this.stage.onTick((dt) => this.tick(dt));
  }

  setTab(t: Tab) {
    this.st.s.tab = t;
    document.body.dataset.tab = t;
    document.querySelectorAll<HTMLElement>('.tabs button').forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    document.getElementById('tab-name')!.textContent = TAB_NAME[t];
    document.getElementById('ctl-tag')!.textContent = t === 'apparatus' ? 'field · current' : t === 'inside' ? 'see Crystal view' : 'record readings';
    this.panel.build(t);
    requestAnimationFrame(() => Object.values(this.plots).forEach((p) => p.resize()));
    this.dirty = true;
  }

  setZoom(z: Zoom, animate = true) {
    this.st.s.zoom = z;
    document.body.dataset.zoom = z;
    document.querySelectorAll<HTMLElement>('.seg-zoom [data-zoom]').forEach((b) => b.classList.toggle('on', b.dataset.zoom === z));
    this.stage.setZoom(z, animate);
    this.dirty = true;
  }

  /** Fold single panels, or hide them all for a clean view (H). Remembered between visits. */
  private bindPanels() {
    const KEY = 'hall-lab-panels';
    const saved: Record<string, boolean> = JSON.parse(localStorage.getItem(KEY) || '{}');
    const save = () => {
      const o: Record<string, boolean> = { clean: document.body.classList.contains('clean') };
      document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => { o[p.dataset.panel!] = p.classList.contains('folded'); });
      localStorage.setItem(KEY, JSON.stringify(o));
    };
    document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => {
      if (saved[p.dataset.panel!]) p.classList.add('folded');
      p.querySelector('.fold')?.addEventListener('click', () => {
        p.classList.toggle('folded');
        requestAnimationFrame(() => Object.values(this.plots).forEach((pl) => pl.resize()));
        save();
      });
    });
    const btn = document.getElementById('btn-panels')!;
    const setClean = (on: boolean) => { document.body.classList.toggle('clean', on); btn.classList.toggle('on', !on); save(); };
    if (saved.clean) setClean(true);
    btn.addEventListener('click', () => setClean(!document.body.classList.contains('clean')));
    window.addEventListener('keydown', (e) => { if ((e.key === 'h' || e.key === 'H') && (e.target as HTMLElement).tagName !== 'INPUT') setClean(!document.body.classList.contains('clean')); });
  }

  /** double-click any part to centre on it; arrow keys / WASD pan; Shift-drag or right-drag pans with the mouse */
  private bindViewing() {
    const el = this.stage.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    el.addEventListener('dblclick', (e) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.stage.camera);
      const root = this.stage.scene === this.stage.bench ? this.bench.root : this.crystal.root;
      const hit = ray.intersectObject(root, true).find((h) => (h.object as THREE.Mesh).isMesh && (h.object as THREE.Mesh).visible && !((h.object as THREE.Mesh).material as THREE.Material).transparent);
      if (!hit) return;
      const cam = this.stage.camera, tgt = this.stage.controls.target;
      const d = cam.position.distanceTo(tgt), nd = THREE.MathUtils.clamp(d * 0.45, this.stage.controls.minDistance * 1.2, 600);
      const dir = cam.position.clone().sub(tgt).normalize();
      this.stage.fly({ target: hit.point.clone(), pos: hit.point.clone().addScaledVector(dir, nd) });
    });
    const held = new Set<string>();
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { held.add(k); e.preventDefault(); this.stage.wake(0.5); }
    });
    window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => held.clear());
    this.stage.onTick((dt) => {
      if (!held.size) return false;
      const cam = this.stage.camera, tgt = this.stage.controls.target;
      const d = cam.position.distanceTo(tgt);
      const fwd = tgt.clone().sub(cam.position).setY(0).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      const mv = new THREE.Vector3();
      if (held.has('w') || held.has('arrowup')) mv.add(fwd);
      if (held.has('s') || held.has('arrowdown')) mv.sub(fwd);
      if (held.has('d') || held.has('arrowright')) mv.add(right);
      if (held.has('a') || held.has('arrowleft')) mv.sub(right);
      if (mv.lengthSq() === 0) return false;
      mv.normalize().multiplyScalar(d * 0.7 * dt);
      tgt.add(mv); cam.position.add(mv);
      return true;
    });
  }

  /** the label whose anchor is closest to the cursor, within 90 px */
  private nearestLabel(list: CSS2DObject[]): CSS2DObject | null {
    if (!this.pointer) return null;
    const r = this.stage.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
    let best: CSS2DObject | null = null, bd = 90;
    for (const o of list) {
      o.getWorldPosition(v).project(this.stage.camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - this.pointer.x, (1 - v.y) / 2 * r.height + r.top - this.pointer.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  private cards() {
    const st = this.st, r = st.r, c = r.c, m = st.m;

    const e = c.n >= c.p;
    document.getElementById('force-card')!.innerHTML = `<div class="card"><h4>One carrier, right now</h4><dl>
      <dt>Majority carrier</dt><dd>${m.kind === 'metal' ? 'electrons' : e ? 'electrons' : 'holes'}</dd>
      <dt>Drift speed v</dt><dd>${fmtSpeed(e ? r.vn : r.vp)}</dd>
      <dt>Push F = q v B</dt><dd>${(Q * (e ? r.vn : r.vp) * Math.abs(st.B)).toExponential(2)} N</dd>
      <dt>Hall field E<sub>H</sub></dt><dd>${Math.abs(r.EH).toFixed(2)} V/m</dd>
      <dt>Hall angle</dt><dd>${(Math.abs(r.hallAngle) * 180 / Math.PI).toFixed(2)}°</dd>
      <dt>n · p (cm⁻³)</dt><dd>${(c.n / 1e6).toExponential(1)} · ${(c.p / 1e6).toExponential(1)}</dd></dl>
      <p class="eqn">balance: q E<sub>H</sub> = q v B</p></div>`;
    // the student's own table: least-squares slope of V against B for the current sample, current and temperature
    const pts = st.rows.filter((p) => p.mat === m.short && Math.abs(p.I - st.I) < 1e-9 && p.T === st.s.T);
    let fit = '<p>Record readings at two or more fields to get the slope.</p>';
    if (pts.length >= 2 && new Set(pts.map((p) => p.B)).size >= 2) {
      const mb = pts.reduce((a, p) => a + p.B, 0) / pts.length, mv = pts.reduce((a, p) => a + p.V, 0) / pts.length;
      const slope = pts.reduce((a, p) => a + (p.B - mb) * (p.V - mv), 0) / pts.reduce((a, p) => a + (p.B - mb) ** 2, 0) / 1000; // V/T
      const RH = (slope * m.t) / st.I;
      fit = `<dl><dt>Slope dV/dB</dt><dd>${(slope * 1000).toFixed(2)} mV/T</dd><dt>Intercept (offset)</dt><dd>${(mv - slope * 1000 * mb).toFixed(2)} mV</dd>
        <dt>R<sub>H</sub> = slope · t / I</dt><dd>${(RH * 1e6).toFixed(0)} cm³/C</dd><dt>n = 1/(q|R<sub>H</sub>|)</dt><dd>${(1 / (Q * Math.abs(RH)) / 1e6).toExponential(2)} cm⁻³</dd></dl>
        <p>From ${pts.length} readings. The intercept is the offset.</p>`;
    }
    document.getElementById('derived-card')!.innerHTML = `<div class="card"><h4>From your table</h4>${fit}</div>`;
  }

  private scaleBar() {
    const z = this.st.s.zoom, el = document.getElementById('scale')!;
    if (z === 'crystal') { el.querySelector('i')!.setAttribute('style', '--w:0px;display:none'); document.getElementById('scale-t')!.textContent = 'schematic · not to scale'; return; }
    const cam = this.stage.camera, d = cam.position.distanceTo(this.stage.controls.target);
    const pxPerMm = this.stage.renderer.domElement.clientHeight / (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    const choices = [0.5, 1, 2, 5, 10, 20, 50, 100, 200];
    const mm = choices.find((c) => c * pxPerMm >= 50) ?? 200;
    el.querySelector('i')!.setAttribute('style', `--w:${(mm * pxPerMm).toFixed(0)}px`);
    document.getElementById('scale-t')!.textContent = mm >= 10 ? `${mm / 10} cm` : `${mm} mm`;
  }

  tick(dt: number): boolean {
    if (this.frozen) dt = 0;
    const st = this.st, r = st.r, c = r.c, m = st.m;
    let busy = false;
    // zoom state follows the camera on the bench: close to the crystal is "Probe", and the magnet opens
    if (this.stage.zoom !== 'crystal' && this.stage.scene === this.stage.bench && !this.stage.flying) {
      const cam = this.stage.camera, tgt = this.stage.controls.target;
      const z: Zoom = cam.position.distanceTo(tgt) < 140 && tgt.distanceTo(CRYSTAL) < 30 ? 'probe' : 'bench';
      if (z !== st.s.zoom) { st.s.zoom = z; document.body.dataset.zoom = z; document.querySelectorAll<HTMLElement>('.seg-zoom [data-zoom]').forEach((b) => b.classList.toggle('on', b.dataset.zoom === z)); }
    }
    this.bench.explodeTarget = st.s.zoom === 'probe' || st.s.explode ? 1 : 0;
    if (this.bench.update({ B: st.B, Bsat: B_SAT, Icoil: st.s.Icoil, I: st.I, Vmeter: r.Vmeter, resolution: RESOLUTION_MV }, dt)) busy = true;
    const inCrystal = st.s.zoom === 'crystal';
    this.crystal.update({ I: st.I, Imax: m.Imax, B: st.B, Bsat: B_SAT, n: c.n, p: c.p, metal: m.kind === 'metal', tanN: c.mun * Math.abs(st.B), tanP: c.mup * Math.abs(st.B), RH: c.RH, VH: r.VH, Vref: 0.02 }, dt, inCrystal);
    if (inCrystal) busy = true;

    // labels: on the bench only the part nearest the cursor, unless Labels is on; crystal labels always
    const lab = st.s.labels;
    const pool = st.s.zoom === 'probe' ? this.bench.probeLabels : st.s.zoom === 'bench' ? this.bench.labels : [];
    const hover = this.nearestLabel(pool);
    for (const o of this.bench.labels) { o.visible = st.s.zoom === 'bench' && (lab || o === hover || o.element.classList.contains('lbl-pole')); o.element.classList.toggle('hover', o === hover); }
    for (const o of this.bench.probeLabels) { o.visible = st.s.zoom === 'probe' && (lab || o === hover); o.element.classList.toggle('hover', o === hover); }
    document.body.classList.toggle('labels-all', lab);
    for (const o of this.crystal.labels) o.visible = inCrystal;
    // the label renderer only touches the scene it draws: hide the other scene's labels by hand
    for (const o of [...this.bench.labels, ...this.bench.probeLabels]) if (inCrystal) o.element.style.display = 'none';
    for (const o of this.crystal.labels) if (!inCrystal) o.element.style.display = 'none';
    document.getElementById('btn-labels')!.classList.toggle('on', lab);
    document.getElementById('btn-explode')!.classList.toggle('on', st.s.explode);

    if (this.dirty) {
      this.readout.update();
      Object.values(this.plots).forEach((p) => p.draw());
      this.cards();
      this.dirty = false;
    }
    this.scaleBar();
    return busy || this.stage.flying;
  }
}

const fmtSpeed = (v: number) => (v >= 1 ? `${v.toFixed(1)} m/s` : v >= 1e-3 ? `${(v * 1e3).toFixed(1)} mm/s` : `${(v * 1e6).toFixed(1)} µm/s`);
