// Inside the crystal (schematic, not to scale): a slab with current along x, field along y and the
// Hall voltage across z. Carriers drift with the current, are pushed sideways by F = q v × B, and
// pile up on one edge until the Hall field they create cancels the push; after that they run straight.
//
// In this view the + Hall contact is the front (+z) edge: for I along +x and B along +y, B × J points
// along −z, away from it. Electrons and holes are both pushed toward +z when I·B > 0.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const LX = 40, TY = 3, WZ = 16;            // slab length, thickness, width (display units)
const N_DOTS = 260, EDGE = 18;

export interface CrystalView {
  I: number; Imax: number; B: number; Bsat: number;
  n: number; p: number; metal: boolean;
  /** tan of the Hall angle for each carrier: μ|B| */
  tanN: number; tanP: number;
  RH: number; VH: number; Vref: number;
}

interface Dot { x: number; y: number; z: number; e: boolean; }

function lbl(html: string, cls = 'lbl lbl-crystal', cx = 0.5, cy = 0.5): CSS2DObject {
  const el = document.createElement('div'); el.className = cls; el.innerHTML = html;
  const o = new CSS2DObject(el); o.center.set(cx, cy); return o;
}

function arrow(color: string, len: number, r: number): THREE.Group {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, emissive: color, emissiveIntensity: 0.25 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), m); shaft.position.y = len / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, r * 6, 20), m); tip.position.y = len + r * 3;
  g.add(shaft, tip);
  return g;
}

export class Crystal {
  root = new THREE.Group();
  labels: CSS2DObject[] = [];
  private dots: Dot[] = [];
  private eMesh: THREE.InstancedMesh; private hMesh: THREE.InstancedMesh;
  private minus: THREE.InstancedMesh; private plus: THREE.InstancedMesh;
  private bArrows = new THREE.Group(); private eArrows = new THREE.Group();
  private iArrow: THREE.Group;
  private iLbl: CSS2DObject; private bLbl: CSS2DObject; private eLbl: CSS2DObject;
  /** how far the edge charge has built up, 0…1 (shown slowed down by about 10¹²) */
  build = 0;
  private key = '';
  private rnd = Math.random;
  /** sideways drift is exaggerated ×4 so a Hall angle of ~0.1 rad is visible; the exact angle is in the readout */
  readonly exaggeration = 4;

  constructor() {
    // the slab: translucent so the carriers inside are visible
    const slab = new THREE.Mesh(new THREE.BoxGeometry(LX, TY, WZ), new THREE.MeshPhysicalMaterial({ color: '#56606e', roughness: 0.25, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false }));
    slab.renderOrder = 2; this.root.add(slab);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(LX, TY, WZ)), new THREE.LineBasicMaterial({ color: '#9aa4ad', transparent: true, opacity: 0.6 }));
    this.root.add(edges);
    // contacts: current at the ends, Hall contacts on the two long edges
    const gold = new THREE.MeshStandardMaterial({ color: '#e5b765', roughness: 0.3, metalness: 1 });
    for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, TY + 0.6, WZ + 0.6), gold); c.position.x = sx * (LX / 2 + 0.6); this.root.add(c); }
    for (const sz of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(4, TY + 0.4, 0.8), gold); c.position.z = sz * (WZ / 2 + 0.4); this.root.add(c); }
    // pole-piece hints above and below
    const poleMat = new THREE.MeshStandardMaterial({ color: '#c4cad0', roughness: 0.3, metalness: 1, transparent: true, opacity: 0.08, depthWrite: false });
    for (const sy of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 1.2, 64), poleMat); p.position.y = sy * 15; this.root.add(p); }

    const dot = new THREE.SphereGeometry(0.22, 10, 8);
    const mk = (c: string) => { const m = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.25), toneMapped: false }), N_DOTS); m.count = 0; m.frustumCulled = false; m.renderOrder = 4; this.root.add(m); return m; };
    this.eMesh = mk('#7fe6da'); this.hMesh = mk('#f0a48f');
    // edge charge: − as a bar, + as a cross
    const bar = new THREE.BoxGeometry(0.9, 0.22, 0.22);
    const plusGeo = mergeCross();
    this.minus = new THREE.InstancedMesh(bar, new THREE.MeshBasicMaterial({ color: '#7fe6da', toneMapped: false }), EDGE * 2); this.minus.count = 0; this.minus.frustumCulled = false; this.root.add(this.minus);
    this.plus = new THREE.InstancedMesh(plusGeo, new THREE.MeshBasicMaterial({ color: '#f0a48f', toneMapped: false }), EDGE * 2); this.plus.count = 0; this.plus.frustumCulled = false; this.root.add(this.plus);

    // field arrows (blue) through the slab, current arrow (gold), Hall-field arrows (ivory)
    for (const x of [-13, 13]) for (const z of [-4.5, 4.5]) { const a = arrow('#8fa8ff', 18, 0.18); a.position.set(x, -9, z); this.bArrows.add(a); }
    this.root.add(this.bArrows);
    this.iArrow = arrow('#e2b457', 30, 0.45); this.iArrow.rotation.z = -Math.PI / 2; this.iArrow.position.set(-17, 0, -WZ / 2 - 5); this.root.add(this.iArrow);
    for (const x of [-10, 10]) { const a = arrow('#e8e2d2', 7, 0.18); a.rotation.x = Math.PI / 2; a.position.set(x, 0, -3.5); this.eArrows.add(a); }
    this.root.add(this.eArrows);

    const add = (o: CSS2DObject, p: THREE.Vector3) => { o.position.copy(p); this.root.add(o); this.labels.push(o); return o; };
    this.bLbl = add(lbl('<b>B</b> magnetic field'), new THREE.Vector3(14, 11, -6));
    this.iLbl = add(lbl('<b>I</b> current'), new THREE.Vector3(-12, 2.5, -WZ / 2 - 5));
    this.eLbl = add(lbl('<b>E<sub>H</sub></b> Hall field'), new THREE.Vector3(10, 2.6, -3));
    add(lbl('<b>+</b> Hall contact', 'lbl lbl-crystal lbl-lead'), new THREE.Vector3(0, 3, WZ / 2 + 1.5));
    add(lbl('<b>−</b> Hall contact', 'lbl lbl-crystal lbl-lead'), new THREE.Vector3(6, 3.4, -WZ / 2 - 1.2));
    this.reseed(1, 0, false);
  }

  /** place the dots: share of electrons from n/(n+p) */
  private reseed(n: number, p: number, metal: boolean) {
    const fe = metal ? 1 : n / (n + p || 1);
    this.dots = Array.from({ length: N_DOTS }, (_, i) => ({
      x: (this.rnd() - 0.5) * LX, y: (this.rnd() - 0.5) * (TY - 0.8), z: (this.rnd() - 0.5) * (WZ - 1), e: i < Math.round(N_DOTS * fe),
    }));
  }

  update(v: CrystalView, dt: number, running: boolean) {
    // anything that changes the balance restarts the build-up of edge charge
    const key = `${Math.sign(v.I)}|${Math.sign(v.B)}|${v.I.toFixed(5)}|${v.B.toFixed(4)}|${(v.n / (v.n + v.p)).toFixed(3)}`;
    if (key !== this.key) {
      const mixChanged = this.key.split('|')[4] !== key.split('|')[4];
      this.key = key; this.build = 0;
      if (mixChanged) this.reseed(v.n, v.p, v.metal);
    }
    if (running) this.build = Math.min(1, this.build + dt / 1.1);
    const sI = Math.sign(v.I), sB = Math.sign(v.B);
    const iRel = Math.abs(v.I) / v.Imax, bRel = Math.abs(v.B) / v.Bsat;

    // arrows: length ∝ magnitude, flipped with the sign
    this.bArrows.visible = bRel > 0.01;
    for (const a of this.bArrows.children) { a.scale.set(1, Math.max(0.05, bRel), 1); a.rotation.x = sB >= 0 ? 0 : Math.PI; a.position.y = sB >= 0 ? -9 : 9; }
    this.iArrow.visible = iRel > 0.01;
    this.iArrow.scale.set(1, Math.max(0.1, iRel), 1);
    this.iArrow.rotation.z = sI >= 0 ? -Math.PI / 2 : Math.PI / 2;
    this.iArrow.position.x = sI >= 0 ? -15 : 15;
    // Hall field E_H = R_H (B × J): along z with sign −sign(R_H)·sB·sI
    const eDir = -Math.sign(v.RH) * sB * sI;
    const eMag = this.build * Math.min(1, Math.abs(v.VH) / v.Vref);
    this.eArrows.visible = eMag > 0.05 && eDir !== 0;
    for (const a of this.eArrows.children) { a.scale.set(1, eMag, 1); a.rotation.x = eDir > 0 ? Math.PI / 2 : -Math.PI / 2; a.position.z = -eDir * 3.5; }
    this.bLbl.visible = this.bArrows.visible; this.iLbl.visible = this.iArrow.visible; this.eLbl.visible = this.eArrows.visible;

    // carriers: drift along x (holes with I, electrons against it), pushed sideways until the edge charge balances
    const speed = 2 + 10 * iRel;
    const side = sI * sB; // +1: pushed toward +z
    const lateral = (tanT: number) => {
      const shown = Math.min(1.4, tanT * this.exaggeration);
      return side * speed * shown * (1 - this.build);
    };
    if (running) {
      const vzE = lateral(v.tanN), vzH = lateral(v.tanP);
      for (const d of this.dots) {
        const vx = iRel > 0 ? (d.e ? -sI : sI) * speed : 0;
        d.x += vx * dt + (this.rnd() - 0.5) * 1.6 * dt * 3;
        d.y += (this.rnd() - 0.5) * 1.2 * dt * 3;
        d.z += (d.e ? vzE : vzH) * dt + (this.rnd() - 0.5) * 1.6 * dt * 3;
        if (d.x > LX / 2) d.x -= LX; if (d.x < -LX / 2) d.x += LX;
        d.y = Math.max(-TY / 2 + 0.4, Math.min(TY / 2 - 0.4, d.y));
        d.z = Math.max(-WZ / 2 + 0.5, Math.min(WZ / 2 - 0.5, d.z));
      }
    }
    const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    let ie = 0, ih = 0;
    for (const d of this.dots) {
      M4.compose(new THREE.Vector3(d.x, d.y, d.z), q, one);
      if (d.e) this.eMesh.setMatrixAt(ie++, M4); else this.hMesh.setMatrixAt(ih++, M4);
    }
    this.eMesh.count = ie; this.hMesh.count = ih;
    this.eMesh.instanceMatrix.needsUpdate = this.hMesh.instanceMatrix.needsUpdate = true;

    // edge charge: the pushed-to edge takes the sign of R_H, the opposite edge the other sign
    const k = Math.round(EDGE * this.build * Math.min(1, Math.abs(v.VH) / v.Vref + (Math.abs(v.VH) > 0 ? 0.15 : 0)));
    const pileZ = side * (WZ / 2 - 0.25), farZ = -pileZ;
    const pileNeg = v.RH < 0;
    let im = 0, ip = 0;
    for (let i = 0; i < k && side !== 0; i++) {
      const x = -LX / 2 + 2 + (i * (LX - 4)) / Math.max(1, EDGE - 1);
      for (const [z, neg] of [[pileZ, pileNeg], [farZ, !pileNeg]] as [number, boolean][]) {
        M4.compose(new THREE.Vector3(x, TY / 2 + 0.3, z), q, one);
        if (neg) this.minus.setMatrixAt(im++, M4); else this.plus.setMatrixAt(ip++, M4);
      }
    }
    this.minus.count = im; this.plus.count = ip;
    this.minus.instanceMatrix.needsUpdate = this.plus.instanceMatrix.needsUpdate = true;
  }
}

/** a small + made of two bars */
function mergeCross(): THREE.BufferGeometry {
  const a = new THREE.BoxGeometry(0.9, 0.22, 0.22), b = new THREE.BoxGeometry(0.22, 0.22, 0.9);
  const pos = [...(a.toNonIndexed().attributes.position.array as Float32Array), ...(b.toNonIndexed().attributes.position.array as Float32Array)];
  const nor = [...(a.toNonIndexed().attributes.normal.array as Float32Array), ...(b.toNonIndexed().attributes.normal.array as Float32Array)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
