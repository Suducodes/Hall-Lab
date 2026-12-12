// The Hall-effect kit at true scale (1 unit = 1 mm), as it stands in a college lab:
// an electromagnet with a 10 mm gap, a germanium Hall probe on a PCB strip hanging in the gap,
// and four instruments whose displays show the live readings.
//
// Orientation: B along world ±x (between the poles), sample current along world ±z (the crystal's
// 10 mm length), Hall voltage across world y (its 5 mm width). The + Hall lead is the top contact:
// for B along +x and I along +z, B × J points along −y, away from the top edge.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { brushed, canvasTex, noise, knurl, MONO, DISPLAY } from './textures';

export const AXIS_Y = 92;     // pole axis and crystal centre height, mm
export const GAP = 10;        // pole gap, mm
export const CRYSTAL = new THREE.Vector3(1.05, AXIS_Y, 0);

const M = {
  iron: new THREE.MeshStandardMaterial({ color: '#2b3946', map: brushed('#e6e6e6', 0.04), roughness: 0.55, metalness: 0.35 }),
  pole: new THREE.MeshStandardMaterial({ color: '#c4cad0', map: brushed('#f4f4f4', 0.1), roughness: 0.28, metalness: 1 }),
  steel: new THREE.MeshStandardMaterial({ color: '#c8cdd2', roughness: 0.25, metalness: 1 }),
  bobbin: new THREE.MeshStandardMaterial({ color: '#1c1f22', roughness: 0.6, metalness: 0.1 }),
  copperEnd: new THREE.MeshStandardMaterial({ color: '#b5713e', roughness: 0.35, metalness: 1 }),
  case: new THREE.MeshStandardMaterial({ color: '#2a3138', map: brushed('#ececec', 0.05), roughness: 0.5, metalness: 0.4 }),
  bezel: new THREE.MeshStandardMaterial({ color: '#15191d', roughness: 0.6, metalness: 0.2 }),
  knob: new THREE.MeshStandardMaterial({ color: '#d8dade', map: knurl(), roughness: 0.4, metalness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: '#e5b765', roughness: 0.28, metalness: 1 }),
  solder: new THREE.MeshStandardMaterial({ color: '#d9dde1', roughness: 0.2, metalness: 1 }),
  ge: new THREE.MeshStandardMaterial({ color: '#4a5260', roughness: 0.22, metalness: 0.7 }),
  red: new THREE.MeshStandardMaterial({ color: '#b3362c', roughness: 0.5 }),
  black: new THREE.MeshStandardMaterial({ color: '#16181b', roughness: 0.5 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#202326', roughness: 0.85 }),
};

function label(name: string, sub: string, cx = 0, cy = 1): CSS2DObject {
  const el = document.createElement('div'); el.className = 'lbl';
  el.innerHTML = `<span class="lbl-dot"></span><span class="lbl-t">${name}</span><span class="lbl-s">${sub}</span>`;
  const o = new CSS2DObject(el); o.center.set(cx, cy); return o;
}

/** copper coil windings: one line per turn, around the core */
function windings(): THREE.Texture {
  const t = canvasTex(256, 512, (g, W, H) => {
    g.fillStyle = '#b06a36'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) {
      const gr = g.createLinearGradient(0, y, 0, y + 4);
      gr.addColorStop(0, 'rgba(255,220,170,.35)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,15,0,.45)');
      g.fillStyle = gr; g.fillRect(0, y, W, 4);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3);
  return t;
}

function pcbTexture(): THREE.Texture {
  // the +x face of the strip: u runs from +z to −z, v from the bottom (crystal) to the top
  return canvasTex(140, 1700, (g, W, H) => {
    g.fillStyle = '#1d5f3e'; g.fillRect(0, 0, W, H);
    noise(g, W, H, 3000, 0.03, 0.05);
    g.strokeStyle = '#d9a64f'; g.lineWidth = 7;
    const xs = [22, 52, 88, 118];
    for (const x of xs) { g.beginPath(); g.moveTo(x, 30); g.lineTo(x, H - 160); g.stroke(); }
    g.fillStyle = '#e1b462';
    for (const x of xs) g.fillRect(x - 12, 14, 24, 24);
    g.save(); g.translate(W / 2 + 4, H - 420); g.rotate(-Math.PI / 2);
    g.fillStyle = 'rgba(240,240,230,.85)'; g.font = `600 34px ${DISPLAY}`; g.textAlign = 'center';
    g.fillText('HALL PROBE', 0, 0); g.font = `500 22px ${MONO}`; g.fillText('Ge · 10 × 5 × 0.5 mm', 0, 30);
    g.restore();
  });
}

function plateTexture(): THREE.Texture {
  return canvasTex(1100, 90, (g, W, H) => {
    g.fillStyle = '#1b232b'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(236,230,214,.8)'; g.font = `600 38px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ELECTROMAGNET  ·  0 – 0.75 T  ·  10 mm GAP', W / 2, H / 2 + 2);
  });
}

/** an instrument with a live red-LED display drawn into a canvas */
export class Instrument {
  group = new THREE.Group();
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private last = '';
  lbl: CSS2DObject;
  constructor(public title: string, public unit: string, sub: string, w = 120, h = 62, d = 130) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.case); body.position.y = h / 2; this.group.add(body);
    const bez = new THREE.Mesh(new THREE.BoxGeometry(w + 2, h + 2, 3), M.bezel); bez.position.set(0, h / 2, d / 2 + 1.5); this.group.add(bez);
    this.canvas.width = 720; this.canvas.height = 360;
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w - 4, h - 4), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.45, metalness: 0.1, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: 0.35 }));
    panel.position.set(0, h / 2, d / 2 + 3.05); this.group.add(panel);
    for (const [x, y] of [[w / 2 - 16, h / 2 + 10], [w / 2 - 16, h / 2 - 12]]) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.5, 7, 32), M.knob); k.rotation.x = Math.PI / 2; k.position.set(x, y, d / 2 + 6.5); this.group.add(k);
    }
    for (const [x, m] of [[w / 2 - 30, M.red], [w / 2 - 18, M.black]] as [number, THREE.Material][]) {
      const j = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 4, 20), m); j.rotation.x = Math.PI / 2; j.position.set(x, 9, d / 2 + 5); this.group.add(j);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 3, 16), M.rubber); f.position.set(sx * (w / 2 - 10), -1.5, sz * (d / 2 - 12)); this.group.add(f);
    }
    this.lbl = label(title, sub);
    this.lbl.position.set(-w / 2 + 6, h + 4, d / 2);
    this.group.add(this.lbl);
    this.set('0.00');
  }
  set(value: string) {
    if (value === this.last) return;
    this.last = value;
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height;
    g.fillStyle = '#20262c'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(236,230,214,.85)'; g.font = `600 30px ${DISPLAY}`; g.textBaseline = 'top'; g.textAlign = 'left';
    g.fillText(this.title.toUpperCase(), 26, 22);
    // LED window
    g.fillStyle = '#070808'; g.fillRect(26, 84, 490, 200);
    g.strokeStyle = '#3a4148'; g.lineWidth = 3; g.strokeRect(26, 84, 490, 200);
    g.fillStyle = '#ff3b2a'; g.shadowColor = 'rgba(255,60,40,.7)'; g.shadowBlur = 18;
    g.font = `600 112px ${MONO}`; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText(value, 392, 176);
    g.font = `600 52px ${MONO}`; g.textAlign = 'left';
    g.fillText(this.unit, 404, 196);
    g.shadowBlur = 0;
    this.tex.needsUpdate = true;
  }
}

export interface BenchView { B: number; Bsat: number; Icoil: number; I: number; Vmeter: number; resolution: number; }

export class Bench {
  root = new THREE.Group();
  left = new THREE.Group();
  right = new THREE.Group();
  labels: CSS2DObject[] = [];
  probeLabels: CSS2DObject[] = [];
  psu = new Instrument('Magnet power supply', 'A', 'sets the coil current, so the field');
  gauss = new Instrument('Digital gaussmeter', 'mT', 'reads B between the poles');
  source = new Instrument('Constant current source', 'mA', 'drives the current through the crystal');
  meter = new Instrument('Digital millivoltmeter', 'mV', 'reads the Hall voltage');
  private field = new THREE.Group();
  private fieldMat = new THREE.MeshBasicMaterial({ color: '#8fa8ff', transparent: true, opacity: 0, depthWrite: false });
  private explodeT = 0; explodeTarget = 0;
  private poleN!: CSS2DObject; private poleS!: CSS2DObject;
  /** unplugged while the magnet is open */
  private coilCables: THREE.Mesh[] = [];
  /** the strip and crystal, for double-click focus and zoom detection */
  probe = new THREE.Group();

  constructor() {
    this.buildMagnet();
    this.buildProbe();
    this.buildInstruments();
    this.buildField();
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent) { m.castShadow = true; m.receiveShadow = true; } });
  }

  private add(o: CSS2DObject, p: THREE.Vector3, list = this.labels, parent: THREE.Object3D = this.root) { o.position.copy(p); parent.add(o); list.push(o); return o; }

  private buildMagnet() {
    const wind = windings();
    const coilMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: wind, roughness: 0.4, metalness: 0.85 });
    // one half, built along +x; the left half is its mirror image
    const half = (g: THREE.Group) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(26, 18, 25, 64), M.pole); pole.rotation.z = -Math.PI / 2; pole.position.set(GAP / 2 + 12.5, AXIS_Y, 0); g.add(pole);
      const face = new THREE.Mesh(new THREE.CircleGeometry(18, 64), M.pole); face.rotation.y = -Math.PI / 2; face.position.set(GAP / 2 - 0.01, AXIS_Y, 0); g.add(face);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 52, 48), M.iron); core.rotation.z = -Math.PI / 2; core.position.set(56, AXIS_Y, 0); g.add(core);
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(50, 50, 40, 96, 1, true), coilMat); coil.rotation.z = -Math.PI / 2; coil.position.set(56, AXIS_Y, 0); g.add(coil);
      for (const x of [34.5, 77.5]) {
        const fl = new THREE.Mesh(new THREE.CylinderGeometry(54, 54, 3, 96), M.bobbin); fl.rotation.z = -Math.PI / 2; fl.position.set(x, AXIS_Y, 0); g.add(fl);
      }
      const col = new THREE.Mesh(new THREE.BoxGeometry(26, 112, 64), M.iron); col.position.set(95, 20 + 56, 0); g.add(col);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 6, 6), M.steel); cap.rotation.z = -Math.PI / 2; cap.position.set(111, AXIS_Y, 0); g.add(cap);
      // coil terminals on top
      for (const z of [-12, 12]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 8, 16), M.gold); t.position.set(56, AXIS_Y + 54, z); g.add(t); }
    };
    half(this.right); half(this.left);
    this.left.scale.x = -1;
    this.root.add(this.left, this.right);
    const base = new THREE.Mesh(new THREE.BoxGeometry(236, 20, 72), M.iron); base.position.set(0, 10, 0); this.root.add(base);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(150, 12), new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5, metalness: 0.3 }));
    plate.position.set(0, 10, 36.1); this.root.add(plate);
    this.add(label('Electromagnet', 'two copper coils on an iron yoke'), new THREE.Vector3(-130, 160, 0));
    this.add(label('Pole pieces', 'tapered to concentrate B in the gap'), new THREE.Vector3(-30, 122, 20));
    this.poleN = this.add(label('N', 'field leaves here', 0.5, 0.5), new THREE.Vector3(-14, AXIS_Y - 26, 0));
    this.poleS = this.add(label('S', 'field enters here', 0.5, 0.5), new THREE.Vector3(14, AXIS_Y - 26, 0));
    this.poleN.element.classList.add('lbl-pole'); this.poleS.element.classList.add('lbl-pole');
  }

  private buildProbe() {
    // stand behind the magnet, arm reaching forward over the gap
    const sb = new THREE.Mesh(new THREE.BoxGeometry(90, 12, 70), M.case); sb.position.set(0, 6, -200); this.root.add(sb);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 262, 24), M.steel); rod.position.set(0, 12 + 131, -200); this.root.add(rod);
    const boss = new THREE.Mesh(new THREE.BoxGeometry(22, 22, 22), M.case); boss.position.set(0, 258, -200); this.root.add(boss);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 194, 20), M.steel); arm.rotation.x = Math.PI / 2; arm.position.set(0, 258, -103); this.root.add(arm);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(18, 18, 24), M.case); clamp.position.set(0, 256, -6); this.root.add(clamp);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 14, 12), M.knob); screw.rotation.z = Math.PI / 2; screw.position.set(14, 256, -6); this.root.add(screw);
    // PCB strip in the y–z plane, 1.6 mm thick along the field
    const faces = Array.from({ length: 6 }, () => new THREE.MeshStandardMaterial({ color: '#1d5f3e', roughness: 0.55 }));
    faces[0] = new THREE.MeshStandardMaterial({ map: pcbTexture(), roughness: 0.55 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 170, 14), faces); strip.position.set(0, 82 + 85, 0); this.probe.add(strip);
    // the germanium crystal: length 10 (z, current), width 5 (y, Hall), thickness 0.5 (x, along B)
    const ge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5, 10), M.ge); ge.position.copy(CRYSTAL); this.probe.add(ge);
    const blob = (p: THREE.Vector3) => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 10), M.solder); s.scale.set(0.6, 1, 1); s.position.copy(p); this.probe.add(s); };
    const xs = CRYSTAL.x + 0.3;
    blob(new THREE.Vector3(xs, AXIS_Y, -5)); blob(new THREE.Vector3(xs, AXIS_Y, 5));             // current contacts
    blob(new THREE.Vector3(xs, AXIS_Y + 2.5, 0.08)); blob(new THREE.Vector3(xs, AXIS_Y - 2.5, 0)); // Hall contacts (0.08 mm misaligned)
    // fine gold wires from the contacts to the strip's traces
    const wire = (a: THREE.Vector3, b: THREE.Vector3) => {
      const c = new THREE.QuadraticBezierCurve3(a, a.clone().add(new THREE.Vector3(0.8, (b.y - a.y) * 0.4, 0)), b);
      this.probe.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.06, 6, false), M.gold));
    };
    const trace = (z: number) => new THREE.Vector3(0.85, AXIS_Y + 6, z);
    wire(new THREE.Vector3(xs, AXIS_Y, -5), trace(-5.2)); wire(new THREE.Vector3(xs, AXIS_Y, 5), trace(5.2));
    wire(new THREE.Vector3(xs, AXIS_Y + 2.5, 0.08), trace(-1.6)); wire(new THREE.Vector3(xs, AXIS_Y - 2.5, 0), trace(1.6));
    this.root.add(this.probe);
    this.add(label('Hall probe', 'crystal on a PCB strip, hung in the gap'), new THREE.Vector3(10, 200, 8));
    this.add(label('Probe stand', 'holds the crystal square to the field'), new THREE.Vector3(10, 270, -200));
    const pl = (n: string, s: string, p: THREE.Vector3, cx = 0, cy = 1) => this.add(label(n, s, cx, cy), p, this.probeLabels);
    pl('Germanium crystal', '10 × 5 × 0.5 mm', new THREE.Vector3(CRYSTAL.x + 0.3, AXIS_Y + 3.4, -5.5), 1, 1);
    pl('+ Hall contact', 'to the millivoltmeter', new THREE.Vector3(xs, AXIS_Y + 2.6, 0.5), 0, 1);
    pl('− Hall contact', 'to the millivoltmeter', new THREE.Vector3(xs, AXIS_Y - 2.6, 0.5), 0, 0);
    pl('Current in', 'from the current source', new THREE.Vector3(xs, AXIS_Y - 0.6, -5.2), 1, 0);
    pl('Current out', '', new THREE.Vector3(xs, AXIS_Y - 0.6, 5.2), 0, 0);
  }

  private buildInstruments() {
    const place = (inst: Instrument, x: number, y: number) => { inst.group.position.set(x, y + 3, 10); this.root.add(inst.group); this.labels.push(inst.lbl); };
    place(this.psu, -235, 0); place(this.gauss, -235, 64);
    place(this.source, 235, 0); place(this.meter, 235, 64);
    // cables: supply to the coils, current source and meter to the probe
    const cable = (pts: THREE.Vector3[], m: THREE.Material, r = 2.2) => { const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, r, 10, false), m); this.root.add(c); return c; };
    this.coilCables.push(cable([new THREE.Vector3(-283, 12, 80), new THREE.Vector3(-265, 4, 130), new THREE.Vector3(-190, 2, 120), new THREE.Vector3(-120, 60, 40), new THREE.Vector3(-56, AXIS_Y + 58, -12)], M.red));
    this.coilCables.push(cable([new THREE.Vector3(-271, 12, 80), new THREE.Vector3(-250, 4, 140), new THREE.Vector3(-150, 2, 140), new THREE.Vector3(-100, 70, 50), new THREE.Vector3(-56, AXIS_Y + 58, 12)], M.black));
    cable([new THREE.Vector3(187, 12, 80), new THREE.Vector3(175, 4, 130), new THREE.Vector3(140, 2, 90), new THREE.Vector3(80, 160, -40), new THREE.Vector3(30, 270, -30), new THREE.Vector3(0, 266, -6)], M.black, 1.8);
    cable([new THREE.Vector3(187, 76, 80), new THREE.Vector3(170, 70, 120), new THREE.Vector3(130, 120, 40), new THREE.Vector3(60, 250, -20), new THREE.Vector3(0, 268, -4)], M.red, 1.8);
  }

  private buildField() {
    // field lines across the gap: brightness ∝ |B|, arrowheads show the direction
    const geo = new THREE.CylinderGeometry(0.18, 0.18, GAP - 0.4, 6); geo.rotateZ(-Math.PI / 2);
    const head = new THREE.ConeGeometry(0.7, 1.6, 10); head.rotateZ(-Math.PI / 2);
    for (const y of [-12, -6, 0, 6, 12]) for (const z of [-12, -6, 6, 12]) {
      if (y * y + z * z > 15 * 15) continue;
      const l = new THREE.Mesh(geo, this.fieldMat); l.position.set(0, AXIS_Y + y, z); this.field.add(l);
      const h = new THREE.Mesh(head, this.fieldMat); h.position.set(GAP / 2 - 1.2, AXIS_Y + y, z); h.name = 'head'; this.field.add(h);
    }
    this.field.renderOrder = 6;
    this.root.add(this.field);
  }

  update(v: BenchView, dt: number): boolean {
    let busy = false;
    if (Math.abs(this.explodeT - this.explodeTarget) > 1e-3) { this.explodeT += (this.explodeTarget - this.explodeT) * Math.min(1, dt * 4); busy = true; }
    const k = this.explodeT;
    this.right.position.x = 70 * k; this.left.position.x = -70 * k;
    for (const c of this.coilCables) c.visible = k < 0.05;
    // field lines fade as the gap opens (the field is only uniform with the poles in place)
    this.fieldMat.opacity = Math.min(0.75, Math.abs(v.B) / v.Bsat) * (1 - k);
    this.field.visible = this.fieldMat.opacity > 0.01;
    const sgn = v.B >= 0 ? 1 : -1;
    for (const c of this.field.children) if (c.name === 'head') { c.rotation.y = sgn > 0 ? 0 : Math.PI; c.position.x = sgn * (GAP / 2 - 1.2); }
    // pole polarity follows the field direction (field runs from N to S)
    this.poleN.position.x = -14 * sgn - 70 * k * sgn; this.poleS.position.x = 14 * sgn + 70 * k * sgn;
    this.poleN.element.style.opacity = this.poleS.element.style.opacity = v.B === 0 ? '0' : '1';
    // the displays
    this.psu.set(v.Icoil.toFixed(2));
    this.gauss.set((v.B * 1000).toFixed(0));
    this.source.set((v.I * 1000).toFixed(2));
    const mv = v.Vmeter * 1000;
    this.meter.set(Math.abs(mv) < v.resolution / 2 ? '0.0' : mv.toFixed(1));
    return busy;
  }
}
