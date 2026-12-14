// Lapangan FTTH: ODC, tiang ODP, joint closure MM, rumah + kantor, kabel udara.
import * as THREE from "three";
import type { StationId, ToolId } from "@/lib/fiber-data";
import { FIELD_NPCS, type NpcDef } from "@/lib/npc-data";
import { makeLabel, shadowed } from "@/lib/three-utils";
import type { StationDef } from "@/lib/splice-lab/world";

export interface NpcInfo {
  def: NpcDef;
  /** Referensi posisi live (berubah tiap frame). */
  pos: THREE.Vector3;
}

export interface FieldRefs {
  group: THREE.Group;
  stations: StationDef[];
  colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  /** Tampilkan/sembunyikan visual fault untuk case aktif. */
  setCaseVisual: (caseId: string, fixed: boolean) => void;
  setToolboxVisible: (tool: ToolId, vis: boolean) => void;
  setBreakReveal: (on: boolean) => void;
  setOdp2Leak: (on: boolean) => void;
  setClosureGlow: (on: boolean) => void;
  setNightField: (on: boolean) => void;
  /** Daftar warga + posisi live untuk dialog. */
  getNpcs: () => NpcInfo[];
  updateAmbient: (t: number, dt: number, px: number, pz: number) => void;
}

interface PulseSeg {
  curve: THREE.CatmullRomCurve3;
  len: number;
  meshes: THREE.Mesh[];
  key: string;
}

export function buildField(): FieldRefs {
  const group = new THREE.Group();

  /** Atap pelana (prism segitiga, bubungan sepanjang sumbu X). */
  function gableRoof(spanX: number, spanZ: number, h: number): THREE.Group {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-spanZ / 2, 0);
    shape.lineTo(spanZ / 2, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: spanX, bevelEnabled: false });
    geo.translate(0, 0, -spanX / 2);
    const prism = new THREE.Mesh(geo, roofMat);
    prism.rotation.y = Math.PI / 2;
    prism.castShadow = true;
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(spanX + 0.1, 0.08, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 }),
    );
    ridge.position.y = h + 0.02;
    ridge.castShadow = true;
    g.add(prism, ridge);
    return g;
  }

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.6 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  const houseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
  const mmMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.55 });

  function ledMesh(okColor = 0x22c55e): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: okColor, emissiveIntensity: 2 }),
    );
  }
  function setLed(m: THREE.Mesh, ok: boolean): void {
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.emissive.set(ok ? 0x22c55e : 0xef4444);
  }
  function glow(colorHex: number, scale: number): THREE.Sprite {
    const cv = document.createElement("canvas");
    cv.width = 64;
    cv.height = 64;
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D tidak tersedia");
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.4, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        color: colorHex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sp.scale.setScalar(scale);
    sp.visible = false;
    return sp;
  }

  // ---------------------------------------------------------------- tanah
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(19, 28),
    new THREE.MeshStandardMaterial({ color: 0x14301c, roughness: 1 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.01, 17.5);
  grass.receiveShadow = true;
  group.add(grass);
  const yard = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 3.4),
    new THREE.MeshStandardMaterial({ color: 0x3f3a32, roughness: 1 }),
  );
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(0, 0.0, 5.4);
  yard.receiveShadow = true;
  group.add(yard);
  const roadMatF = new THREE.MeshStandardMaterial({ color: 0x23272f, roughness: 0.95 });
  const road = new THREE.Mesh(new THREE.BoxGeometry(30, 0.02, 3.6), roadMatF);
  road.position.set(0, 0.005, 9.2);
  road.receiveShadow = true;
  group.add(road);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
  for (let dx = -14; dx <= 14; dx += 2) {
    if (dx > -2.6 && dx < 1.8) continue; // area pertigaan
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.025, 0.09), dashMat);
    dash.position.set(dx, 0.008, 9.2);
    group.add(dash);
  }
  // trotoar pejalan kaki sisi utara & selatan jalan
  const walkMatF = new THREE.MeshStandardMaterial({ color: 0x707880, roughness: 0.95 });
  for (const wz of [6.95, 11.45]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(30, 0.03, 0.7), walkMatF);
    w.position.set(0, 0.008, wz);
    w.receiveShadow = true;
    group.add(w);
  }
  // cabang pertigaan ke selatan (menuju gerbang distrik/kota), x -1.5..0.7
  const branchF = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.02, 22.6), roadMatF);
  branchF.position.set(-0.4, 0.007, 18.7);
  branchF.receiveShadow = true;
  group.add(branchF);
  for (let z = 12.5; z <= 29; z += 2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.7), dashMat);
    dash.position.set(-0.4, 0.019, z);
    group.add(dash);
  }
  // zebra cross di pertigaan (selaras jalur pejalan kaki x 0.8..2.0)
  const zebraMatF = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let z = 7.7; z <= 10.7; z += 0.75) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.022, 0.4), zebraMatF);
    s.position.set(1.4, 0.017, z);
    group.add(s);
  }
  // jalur pejalan kaki lab → kota (sisi timur cabang), x 0.8..2.0
  const footF = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.03, 19),
    new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.95 }),
  );
  footF.position.set(1.4, 0.008, 20.5);
  footF.receiveShadow = true;
  group.add(footF);
  const jLabelF = makeLabel("PERTIGAAN JL. LAB — KOTA ↓", { scale: 0.0026 });
  jLabelF.position.set(-0.4, 3.6, 9.2);
  group.add(jLabelF);
  // lampu lalu lintas pertigaan: 2 fase (sumbu barat-timur / cabang kota)
  const tlPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.4 });
  const tlHeadMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  function tlLamp(color: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0.06, roughness: 0.4 });
  }
  const ewRed = tlLamp(0xef4444);
  const ewYel = tlLamp(0xeab308);
  const ewGrn = tlLamp(0x22c55e);
  const brRed = tlLamp(0xef4444);
  const brYel = tlLamp(0xeab308);
  const brGrn = tlLamp(0x22c55e);
  function trafficLight(x: number, z: number, rotY: number, mats: THREE.MeshStandardMaterial[]): void {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.0, 10), tlPoleMat);
    pole.position.y = 1.5;
    pole.castShadow = true;
    g.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.24), tlHeadMat);
    head.position.y = 3.2;
    head.castShadow = true;
    g.add(head);
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mats[i]);
      lamp.position.set(0, 3.5 - i * 0.3, 0.13);
      g.add(lamp);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    group.add(g);
  }
  trafficLight(-3.0, 6.4, -Math.PI / 2, [ewRed, ewYel, ewGrn]);
  trafficLight(2.6, 6.4, Math.PI / 2, [ewRed, ewYel, ewGrn]);
  trafficLight(-1.9, 12.3, 0, [brRed, brYel, brGrn]);
  // garis henti putih di tiap pendekat
  const stopMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (const [sx, sz, w, d] of [[-3.2, 10.1, 0.35, 1.5], [2.4, 8.3, 0.35, 1.5], [-0.4, 13.7, 1.8, 0.35]] as Array<[number, number, number, number]>) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.022, d), stopMat);
    bar.position.set(sx, 0.02, sz);
    group.add(bar);
  }
  // ------------------------------------------------- area belakang lab
  const backColliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  interface BackCar {
    g: THREE.Group;
    wheels: THREE.Group[];
    dir: 1 | -1;
    speed: number;
    wheelR: number;
  }
  const backCars: BackCar[] = [];
  const extraBeams: THREE.Sprite[] = [];
  // tanah dasar menutup seluruh halaman (termasuk belakang lab + konektor)
  const backGround = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 52),
    new THREE.MeshStandardMaterial({ color: 0x14301c, roughness: 1 }),
  );
  backGround.rotation.x = -Math.PI / 2;
  backGround.position.set(1, -0.02, 5.5);
  backGround.receiveShadow = true;
  group.add(backGround);
  // jalan raya belakang (timur-barat) + marka
  const backRoad = new THREE.Mesh(new THREE.BoxGeometry(36, 0.02, 3.6), roadMatF);
  backRoad.position.set(0, 0.005, -12);
  backRoad.receiveShadow = true;
  group.add(backRoad);
  for (let dx = -17; dx <= 17; dx += 2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.025, 0.09), dashMat);
    dash.position.set(dx, 0.017, -12);
    group.add(dash);
  }
  // trotoar sisi utara jalan belakang
  const backWalk = new THREE.Mesh(new THREE.BoxGeometry(36, 0.03, 0.7), walkMatF);
  backWalk.position.set(0, 0.008, -14.15);
  backWalk.receiveShadow = true;
  group.add(backWalk);
  // konektor utara-selatan: jalan depan ↔ jalan belakang
  for (const cx of [-14, 14]) {
    const link = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.02, 23.5), roadMatF);
    link.position.set(cx, 0.006, -1.5);
    link.receiveShadow = true;
    group.add(link);
    for (let dz = -12; dz <= 9; dz += 2.4) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.7), dashMat);
      dash.position.set(cx, 0.018, dz);
      group.add(dash);
    }
  }
  // gedung-gedung belakang lab
  const bldgWinMat = new THREE.MeshStandardMaterial({
    color: 0x9fc3e0,
    emissive: 0xffdf80,
    emissiveIntensity: 0,
    roughness: 0.3,
    metalness: 0.4,
  });
  const bldgTrimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  function gedung(x0: number, x1: number, z0: number, z1: number, h: number, color: number, label: string): void {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
    );
    body.position.set(cx, h / 2, cz);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.25, d + 0.3), bldgTrimMat);
    trim.position.set(cx, h + 0.12, cz);
    group.add(trim);
    // baris jendela di sisi selatan (menghadap jalan)
    for (let y = 2.2; y < h - 0.6; y += 3) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(1, w - 1.2), 1.3), bldgWinMat);
      win.position.set(cx, y, z1 + 0.02);
      group.add(win);
    }
    const lb = makeLabel(label, { scale: 0.0026 });
    lb.position.set(cx, h + 1.1, cz);
    group.add(lb);
    backColliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
  }
  gedung(-7, -1, -18, -15, 9, 0x8fa8bf, "NOC — Operation Center");
  gedung(3, 9, -18, -15, 12, 0xb0a08c, "Kantor Operasional");
  gedung(-12, -9, -18, -15.5, 4, 0x7d8a99, "Gudang Fiber");
  gedung(10, 12, -16.5, -14.5, 3, 0x9aa5b1, "Gardu Listrik");
  // halte kecil di tepi jalan belakang
  const haltPoleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
  for (const px of [-2.2, 2.2]) {
    const hp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), haltPoleMat);
    hp.position.set(px, 1.2, -14.2);
    hp.castShadow = true;
    group.add(hp);
  }
  const haltRoof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.08, 1.2), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.6 }));
  haltRoof.position.set(0, 2.45, -14.2);
  haltRoof.castShadow = true;
  group.add(haltRoof);
  const haltLb = makeLabel("HALTE — Jl. Belakang Lab", { scale: 0.0022 });
  haltLb.position.set(0, 2.9, -14.2);
  group.add(haltLb);
  backColliders.push(
    { minX: -2.3, maxX: -2.1, minZ: -14.3, maxZ: -14.1 },
    { minX: 2.1, maxX: 2.3, minZ: -14.3, maxZ: -14.1 },
  );
  // ---- bis kota di jalan belakang (lajur timur)
  function spawnBus(): void {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 1.1, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5, metalness: 0.3 }),
    );
    body.position.y = 0.9;
    body.castShadow = true;
    const winStrip = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.5, 1.62),
      new THREE.MeshStandardMaterial({ color: 0xbfe3f5, roughness: 0.2, metalness: 0.4 }),
    );
    winStrip.position.y = 1.15;
    g.add(body, winStrip);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const wheels: THREE.Group[] = [];
    for (const [wx, wz] of [[-1.3, -0.7], [1.3, -0.7], [-1.3, 0.7], [1.3, 0.7]] as Array<[number, number]>) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.35, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 14), tireMat);
      tire.rotation.x = Math.PI / 2;
      pivot.add(tire);
      g.add(pivot);
      wheels.push(pivot);
    }
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    h.position.set(2.02, 0.7, 0);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    tl.position.set(-2.02, 0.7, 0);
    g.add(h, tl);
    const beam = glow(0xfff7cc, 0.9);
    beam.position.set(2.2, 0.7, 0);
    beam.visible = true;
    g.add(beam);
    extraBeams.push(beam);
    const lb = makeLabel("BUS KOTA", { scale: 0.002 });
    lb.position.set(0, 2.1, 0);
    g.add(lb);
    g.position.set(-16, 0, -11.1);
    group.add(g);
    backCars.push({ g, wheels, dir: 1, speed: 4.5, wheelR: 0.35 });
  }
  // ---- sepeda motor + pengendara (lajur barat)
  function spawnMotor(): void {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.25, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.3 }),
    );
    frame.position.y = 0.5;
    frame.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 }));
    handle.position.set(0.55, 0.72, 0);
    const lampM = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.16), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    lampM.position.set(0.62, 0.62, 0);
    g.add(frame, handle, lampM);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const wheels: THREE.Group[] = [];
    for (const wx of [-0.45, 0.45]) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.25, 0);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 14), tireMat);
      tire.rotation.x = Math.PI / 2;
      pivot.add(tire);
      g.add(pivot);
      wheels.push(pivot);
    }
    // pengendara: badan + kepala + helm
    const rider = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.8 }),
    );
    rider.position.set(-0.1, 0.95, 0);
    rider.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8b88a, roughness: 0.7 }),
    );
    head.position.set(-0.1, 1.32, 0);
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
    );
    helm.position.set(-0.1, 1.36, 0);
    g.add(rider, head, helm);
    g.rotation.y = Math.PI;
    g.position.set(16, 0, -12.9);
    group.add(g);
    backCars.push({ g, wheels, dir: -1, speed: 7.5, wheelR: 0.25 });
  }
  spawnBus();
  spawnMotor();
  // semak hias
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 1 });
  for (const [bx, bz, bs] of [[-6.5, 6, 0.5], [6.5, 6, 0.6], [-7, 20, 0.7], [7.5, 26, 0.6]] as Array<[number, number, number]>) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(bs, 12, 10), bushMat);
    bush.position.set(bx, bs * 0.7, bz);
    bush.castShadow = true;
    group.add(bush);
  }

  // ---------------------------------------------------------------- pagar
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
  function fenceRun(x0: number, z0: number, x1: number, z1: number): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.round(len / 3.2));
    for (let i = 0; i <= n; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), fenceMat);
      post.position.set(x0 + ((x1 - x0) * i) / n, 0.65, z0 + ((z1 - z0) * i) / n);
      post.castShadow = true;
      group.add(post);
    }
    for (const ry of [0.55, 1.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), fenceMat);
      rail.position.set((x0 + x1) / 2, ry, (z0 + z1) / 2);
      rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      group.add(rail);
    }
  }
  fenceRun(-8, 5.6, -8, 7.6);
  fenceRun(-8, 10.8, -8, 30);
  fenceRun(8, 4.4, 8, 7.6);
  fenceRun(8, 10.8, 8, 30);
  fenceRun(-8, 30, -1.2, 30);
  fenceRun(2.2, 30, 8, 30);
  // gapura gerbang distrik (celah x -1..2)
  for (const gx of [-1.2, 2.2]) {
    const gp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.22), fenceMat);
    gp.position.set(gx, 1.3, 30);
    gp.castShadow = true;
    group.add(gp);
  }
  const distBeam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.2, 0.2), fenceMat);
  distBeam.position.set(0.5, 2.65, 30);
  group.add(distBeam);
  const distLabel = makeLabel("GERBANG DISTRIK", { scale: 0.003 });
  distLabel.position.set(0.5, 3.05, 30);
  group.add(distLabel);
  // palang pintu perlintasan jalan (terbuka)
  for (const gx of [-8, 8]) {
    const gp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), fenceMat);
    gp.position.set(gx, 0.75, 7.9);
    gp.castShadow = true;
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.6, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }),
    );
    arm.position.set(gx, 2.2, 7.9);
    arm.rotation.z = gx < 0 ? -0.5 : 0.5;
    group.add(gp, arm);
  }

  // gapura keluar lab
  for (const gx of [-1.6, 1.6]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.18), fenceMat);
    p.position.set(gx, 1.2, 6.8);
    p.castShadow = true;
    group.add(p);
  }
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.18), fenceMat);
  gateBeam.position.set(0, 2.45, 6.8);
  group.add(gateBeam);
  const gateLabel = makeLabel("AREA LAPANGAN", { scale: 0.003 });
  gateLabel.position.set(0, 2.85, 6.8);
  group.add(gateLabel);

  // ------------------------------------------------- kotak alat lapangan
  const toolboxG = new THREE.Group();
  toolboxG.position.set(2.2, 0, 6.0);
  const tbBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.45), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 }));
  tbBody.position.y = 0.55;
  for (const [lx, lz] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.06), darkMat);
    leg.position.set(lx, 0.18, lz);
    toolboxG.add(leg);
  }
  const tbVfl = new THREE.Group();
  const tbVflBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.17, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));
  const tbVflTip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 2.2 }));
  tbVflTip.position.y = -0.1;
  tbVfl.add(tbVflBody, tbVflTip);
  tbVfl.rotation.z = Math.PI / 2;
  tbVfl.position.set(-0.15, 0.79, 0);
  const tbOpm = new THREE.Group();
  const tbOpmBody = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.2), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }));
  tbOpm.add(tbOpmBody);
  tbOpm.position.set(0.16, 0.78, 0);
  const tbLabel = makeLabel("Kotak Alat: VFL + OPM", { scale: 0.0024 });
  tbLabel.position.set(0, 1.25, 0);
  toolboxG.add(tbBody, tbVfl, tbOpm, tbLabel);
  shadowed(toolboxG);
  group.add(toolboxG);

  // ---------------------------------------------------------------- ODC
  const odcG = new THREE.Group();
  odcG.position.set(-4, 0, 12.5);
  const odcCab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 0.75), cabMat);
  odcCab.position.y = 0.8;
  const odcDoor = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.04), new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.6 }));
  odcDoor.position.set(0, 0.78, 0.39);
  const odcLed = ledMesh();
  odcLed.position.set(0.45, 1.5, 0.4);
  const odcLabel = makeLabel("ODC + Splitter 1:4", { scale: 0.0026 });
  odcLabel.position.set(0, 2.1, 0);
  // tiang penyangga agar kabel udara lewat di atas pandangan
  const odcMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), poleMat);
  odcMast.position.set(-0.4, 1.6, -0.2);
  odcMast.castShadow = true;
  odcG.add(odcCab, odcDoor, odcLed, odcLabel, odcMast);
  shadowed(odcG);
  group.add(odcG);

  // ---------------------------------------------------------------- tiang
  function pole(x: number, z: number, h = 5.2): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, h, 10), poleMat);
    p.position.y = h / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.09), poleMat);
    arm.position.y = h - 0.5;
    g.add(p, arm);
    shadowed(g);
    return g;
  }
  function odpBox(parent: THREE.Group, y: number): { box: THREE.Mesh; led: THREE.Mesh } {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.32), boxMat);
    box.position.set(0, y, -0.22);
    box.castShadow = true;
    const led = ledMesh();
    led.position.set(0.18, y + 0.42, -0.24);
    parent.add(box, led);
    return { box, led };
  }

  const pole1 = pole(-3.5, 17);
  const odp1 = odpBox(pole1, 2.2);
  const lbOdp1 = makeLabel("ODP-1 (1:8)", { scale: 0.0026 });
  lbOdp1.position.set(0, 3.3, 0);
  pole1.add(lbOdp1);
  group.add(pole1);

  const pole2 = pole(3.5, 17);
  const odp2 = odpBox(pole2, 2.2);
  const lbOdp2 = makeLabel("ODP-2 (1:8)", { scale: 0.0026 });
  lbOdp2.position.set(0, 3.3, 0);
  pole2.add(lbOdp2);
  // tray ODP-2 terbuka (tempat repair splice ulang)
  const odp2Tray = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.24), darkMat);
  odp2Tray.position.set(0, 1.95, -0.24);
  pole2.add(odp2Tray);
  const odp2Joint = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xbef264 }),
  );
  odp2Joint.position.set(0, 2.0, -0.24);
  pole2.add(odp2Joint);
  const odp2Leak = glow(0xef4444, 0.9);
  odp2Leak.position.set(0, 2.0, -0.34);
  pole2.add(odp2Leak);
  group.add(pole2);

  // ------------------------------------------------- closure MM di tiang
  const poleC = pole(6.2, 14.5, 4.6);
  const closureBox = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }));
  closureBox.position.set(0, 1.6, -0.2);
  closureBox.castShadow = true;
  poleC.add(closureBox);
  const closurePorts: THREE.Mesh[] = [];
  const portCols = [0x2563eb, 0xf97316, 0x16a34a, 0x92400e];
  for (let i = 0; i < 4; i++) {
    const port = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: portCols[i], roughness: 0.4, emissive: portCols[i], emissiveIntensity: 0.7 }),
    );
    port.rotation.x = Math.PI / 2;
    port.position.set(-0.15 + i * 0.1, 1.45, -0.37);
    poleC.add(port);
    closurePorts.push(port);
  }
  const closureGlow = glow(0xef4444, 0.8);
  closureGlow.position.set(0.05, 1.45, -0.44);
  poleC.add(closureGlow);
  const lbClosure = makeLabel("Joint Closure MM 4-core", { scale: 0.0024 });
  lbClosure.position.set(0, 2.7, 0);
  poleC.add(lbClosure);
  group.add(poleC);

  // ---------------------------------------------------------------- rumah
  // Rumah berongga yang bisa dimasuki: pintu di dinding utara (terbuka),
  // perabot + ONT dalam + surat laporan warga di atas meja.
  interface House {
    g: THREE.Group;
    led: THREE.Mesh;
  }
  const houseColliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  // atap + batas tiap rumah (atap disembunyikan saat pemain di dalam)
  const houseRoofs: Array<{ mesh: THREE.Object3D; minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  function house(x: number, z: number, tag: string, ontTag: string, w = 2.2): House {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const T = 0.12; // tebal dinding
    const H = 2.6; // tinggi dinding
    const hw = w / 2;
    // lantai
    const hFloor = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.06, 2),
      new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9 }),
    );
    hFloor.position.y = 0.03;
    hFloor.receiveShadow = true;
    g.add(hFloor);
    // dinding utara 2 segmen (celah pintu x -0.45..0.45) + selatan + barat + timur
    const wallN1 = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.45, H, T), houseMat);
    wallN1.position.set(-(0.45 + (hw - 0.45) / 2), H / 2, -1 + T / 2);
    const wallN2 = wallN1.clone();
    wallN2.position.x = -wallN1.position.x;
    const wallS = new THREE.Mesh(new THREE.BoxGeometry(w, H, T), houseMat);
    wallS.position.set(0, H / 2, 1 - T / 2);
    const wallW = new THREE.Mesh(new THREE.BoxGeometry(T, H, 2), houseMat);
    wallW.position.set(-hw + T / 2, H / 2, 0);
    const wallE = wallW.clone();
    wallE.position.x = -wallW.position.x;
    g.add(wallN1, wallN2, wallS, wallW, wallE);
    // kusen + daun pintu terbuka + ambang
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    for (const px of [-0.45, 0.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 0.16), doorFrameMat);
      post.position.set(px, 1.05, -1);
      g.add(post);
    }
    const doorHead = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.16), doorFrameMat);
    doorHead.position.set(0, 2.18, -1);
    g.add(doorHead);
    const wallNTop = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, T), houseMat);
    wallNTop.position.set(0, 2.4, -1 + T / 2);
    g.add(wallNTop);
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 2.0, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 }),
    );
    leaf.position.set(-0.75, 1.03, -1.28);
    leaf.rotation.y = -0.7;
    leaf.castShadow = true;
    g.add(leaf);
    const roof = gableRoof(w + 0.5, 2.5, 0.9);
    roof.position.y = H;
    houseRoofs.push({ mesh: roof, minX: x - hw - 0.4, maxX: x + hw + 0.4, minZ: z - 1.4, maxZ: z + 1.4 });
    const ont = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.14), darkMat);
    ont.position.set(w / 4, 1.0, -1.02);
    const led = ledMesh();
    led.position.set(w / 4, 1.2, -1.04);
    const lb = makeLabel(tag, { scale: 0.0026 });
    lb.position.set(0, 3.9, 0);
    const lbOnt = makeLabel(ontTag, { scale: 0.002 });
    lbOnt.position.set(w / 4, 1.5, -1.0);
    g.add(roof, ont, led, lb, lbOnt);
    // ---- interior: ranjang, meja + surat laporan, ONT dalam, lampu, karpet
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.9 });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 1.5), bedMat);
    bed.position.set(-0.6, 0.22, 0.15);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.12, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }),
    );
    pillow.position.set(-0.6, 0.44, -0.45);
    g.add(bed, pillow);
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    const hTable = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.5), tableMat);
    hTable.position.set(0.65, 0.55, 0.35);
    const hLeg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.07), tableMat);
    hLeg.position.set(0.65, 0.3, 0.35);
    const hStool = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 10), tableMat);
    hStool.position.set(0.65, 0.22, -0.3);
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.9, side: THREE.DoubleSide }),
    );
    note.rotation.x = -Math.PI / 2;
    note.rotation.z = 0.3;
    note.position.set(0.65, 0.585, 0.35);
    g.add(hTable, hLeg, hStool, note);
    const noteLb = makeLabel("Laporan warga", { scale: 0.0016 });
    noteLb.position.set(0.65, 1.0, 0.35);
    g.add(noteLb);
    const ontIn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.24), darkMat);
    ontIn.position.set(0.93, 1.1, 0.3);
    const ontInLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    );
    ontInLed.position.set(0.87, 1.1, 0.3);
    g.add(ontIn, ontInLed);
    const ceilLamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.05, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xfff6e0 }),
    );
    ceilLamp.position.set(0, 2.5, 0);
    const ceilGlow = glow(0xffe6b3, 0.9);
    ceilGlow.position.set(0, 2.4, 0);
    ceilGlow.visible = true;
    g.add(ceilLamp, ceilGlow);
    const hRug = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 20),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 1 }),
    );
    hRug.rotation.x = -Math.PI / 2;
    hRug.position.set(0.1, 0.07, 0.1);
    g.add(hRug);
    shadowed(g);
    group.add(g);
    // collider dinding + ranjang + meja (celah pintu bebas)
    houseColliders.push(
      { minX: x - hw, maxX: x - 0.45, minZ: z - 1.06, maxZ: z - 0.94 },
      { minX: x + 0.45, maxX: x + hw, minZ: z - 1.06, maxZ: z - 0.94 },
      { minX: x - hw, maxX: x + hw, minZ: z + 0.94, maxZ: z + 1.06 },
      { minX: x - hw, maxX: x - hw + T, minZ: z - 1.06, maxZ: z + 1.06 },
      { minX: x + hw - T, maxX: x + hw, minZ: z - 1.06, maxZ: z + 1.06 },
      { minX: x - 0.95, maxX: x - 0.25, minZ: z - 0.6, maxZ: z + 0.9 },
      { minX: x + 0.45, maxX: x + 0.85, minZ: z + 0.1, maxZ: z + 0.6 },
    );
    return { g, led };
  }
  const houseA = house(-6.1, 24, "Rumah A", "ONT-A");
  const houseB = house(-3.4, 25.5, "Rumah B", "ONT-B");
  const houseC = house(3.4, 25.5, "Rumah C", "ONT-C");
  const houseD = house(6.1, 24, "Rumah D", "ONT-D");
  // kantor (MM)
  const kantorG = new THREE.Group();
  kantorG.position.set(6.3, 0, 27.2);
  const kantorBody = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 2.4), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 }));
  kantorBody.position.y = 1.1;
  const kantorRoof = gableRoof(3.5, 2.9, 1.0);
  kantorRoof.position.y = 2.2;
  const kantorOnt = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.14), darkMat);
  kantorOnt.position.set(-0.8, 1.1, -1.22);
  const kantorLed = ledMesh();
  kantorLed.position.set(-0.8, 1.32, -1.24);
  const lbKantor = makeLabel("KANTOR (MM)", { scale: 0.0028 });
  lbKantor.position.set(0, 3.7, 0);
  kantorG.add(kantorBody, kantorRoof, kantorOnt, kantorLed, lbKantor);
  shadowed(kantorG);
  group.add(kantorG);

  // ------------------------------------------------- kabel udara + pulsa
  const pulses: PulseSeg[] = [];
  function aerial(a: THREE.Vector3, b: THREE.Vector3, sag: number, key: string, mat: THREE.Material): void {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= sag;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022, 6), mat);
    group.add(tube);
    const seg: PulseSeg = { curve, len: curve.getLength(), meshes: [], key };
    for (let i = 0; i < 2; i++) {
      const pm = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
      );
      pm.userData.off = i / 2;
      group.add(pm);
      seg.meshes.push(pm);
    }
    pulses.push(seg);
  }
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  aerial(V3(8.2, 3.2, 3.8), V3(-4.4, 3.1, 12.3), 0.35, "feeder", cableMat);
  aerial(V3(-4.4, 3.1, 12.3), V3(-3.5, 4.4, 17), 0.4, "up-odp1", cableMat);
  aerial(V3(-4.4, 3.1, 12.3), V3(3.5, 4.4, 17), 0.5, "up-odp2", cableMat);
  aerial(V3(-3.5, 4.2, 17), V3(-6.1, 2.4, 23.2), 0.5, "dropA", cableMat);
  aerial(V3(-3.5, 4.2, 17), V3(-3.4, 2.4, 24.7), 0.5, "dropB", cableMat);
  aerial(V3(3.5, 4.2, 17), V3(3.4, 2.4, 24.7), 0.5, "dropC", cableMat);
  aerial(V3(3.5, 4.2, 17), V3(6.1, 2.4, 23.2), 0.5, "dropD", cableMat);
  aerial(V3(-4, 2.4, 12.5), V3(6.2, 3.6, 14.5), 0.6, "mm1", mmMat);
  aerial(V3(6.2, 3.4, 14.5), V3(6.3, 2.6, 26.2), 0.7, "mm2", mmMat);

  // titik putus dropcore C (tengah bentangan)
  const breakPos = V3(3.45, 2.5, 20.85);
  const dangleMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      breakPos.clone().add(V3(s * 0.12, 0, 0)),
      breakPos.clone().add(V3(s * 0.2, -0.25, 0.05)),
      breakPos.clone().add(V3(s * 0.16, -0.5, 0.1)),
    ]);
    const dangle = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.02, 6), dangleMat);
    dangle.visible = false;
    dangle.userData.isDangle = true;
    group.add(dangle);
  }
  const breakGlow = glow(0xef4444, 0.9);
  breakGlow.position.copy(breakPos);
  group.add(breakGlow);
  const breakLabel = makeLabel("PUTUS", { scale: 0.0026, fg: "#fecaca" });
  breakLabel.position.copy(breakPos).add(V3(0, 0.55, 0));
  breakLabel.visible = false;
  group.add(breakLabel);

  // ------------------------------------------------- lampu jalan
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  for (const [lx, lz] of [[-6.5, 11.45], [6.5, 11.45]]) {
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 8), poleMat);
    lp.position.set(lx, 2.2, lz);
    lp.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.24), lampHeadMat);
    head.position.set(lx, 4.4, lz);
    group.add(lp, head);
  }
  const lampLight1 = new THREE.PointLight(0xffe6b3, 14, 14, 1.9);
  lampLight1.position.set(-6.5, 4.2, 11.45);
  const lampLight2 = new THREE.PointLight(0xffe6b3, 14, 14, 1.9);
  lampLight2.position.set(6.5, 4.2, 11.45);
  group.add(lampLight1, lampLight2);
  // 2 tiang lampu tambahan di tepi jalan (emissive + glow, tanpa point light)
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  for (const [lx, lz] of [[-2.5, 6.95], [2.5, 6.95]] as Array<[number, number]>) {
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 8), poleMat);
    lp.position.set(lx, 2.3, lz);
    lp.castShadow = true;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.0), poleMat);
    armL.position.set(lx, 4.55, lz + 0.45);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.22), lampHeadMat);
    head.position.set(lx, 4.5, lz + 0.9);
    group.add(lp, armL, head);
  }
  // halo + genangan cahaya semua lampu jalan
  const lampHalos: THREE.Sprite[] = [];
  const lampPools: THREE.Mesh[] = [];
  for (const [lx, lz] of [[-6.5, 11.45], [6.5, 11.45], [-2.5, 7.85], [2.5, 7.85]] as Array<[number, number]>) {
    const halo = glow(0xffe6b3, 1.3);
    halo.position.set(lx, 4.4, lz);
    halo.visible = true;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx, 0.02, lz);
    group.add(halo, pool);
    lampHalos.push(halo);
    lampPools.push(pool);
  }

  // ---------------------------------------------------------------- pohon
  function mulberry32(seed: number): () => number {
    let a = seed;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(42);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.9 });
  const leafCols = [0x166534, 0x15803d, 0x14532d];
  const treeSpots: Array<[number, number]> = [
    [-7.1, 6.05], [-7.1, 12], [-7.1, 19], [-7.1, 26],
    [7.1, 6], [7.1, 13], [7.1, 20],
    [-6, 28.5], [-2.5, 28.8], [1.5, 28.5], [-2.7, 19.0],
  ];
  const treeColliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  for (const [tx, tz] of treeSpots) {
    const jx = tx + (rand() - 0.5) * 0.5;
    const jz = tz + (rand() - 0.5) * 0.5;
    treeColliders.push({ minX: jx - 0.3, maxX: jx + 0.3, minZ: jz - 0.3, maxZ: jz + 0.3 });
    const s = 0.85 + rand() * 0.4;
    const tree = new THREE.Group();
    tree.position.set(jx, 0, jz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.13 * s, 1.6 * s, 8), trunkMat);
    trunk.position.y = 0.8 * s;
    trunk.castShadow = true;
    tree.add(trunk);
    const blobs = 2 + Math.floor(rand() * 2);
    for (let b = 0; b < blobs; b++) {
      const r = (0.75 + rand() * 0.35) * s;
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(r, 12, 10),
        new THREE.MeshStandardMaterial({ color: leafCols[Math.floor(rand() * 3)], roughness: 1 }),
      );
      leaf.position.set((rand() - 0.5) * 0.9 * s, (1.9 + b * 0.55) * s, (rand() - 0.5) * 0.9 * s);
      leaf.castShadow = true;
      tree.add(leaf);
    }
    group.add(tree);
  }

  // ---------------------------------------------------------------- NPC
  const shirtCols = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x9333ea, 0xe2e8f0];
  const skinCols = [0xd9a066, 0x8d5524, 0xf1c27d];
  interface Npc {
    g: THREE.Group;
    armL: THREE.Group;
    armR: THREE.Group;
    tx: number;
    tz: number;
    speed: number;
    wait: number;
    phase: number;
    yard: Array<[number, number]> | null;
    yardIdx: number;
  }
  const npcs: Npc[] = [];
  function spawnNpc(sx: number, sz: number, yard: Array<[number, number]> | null, defIdx: number): void {
    const def = FIELD_NPCS[defIdx % FIELD_NPCS.length];
    const g = new THREE.Group();
    const shirt = shirtCols[Math.floor(rand() * shirtCols.length)];
    const skin = skinCols[Math.floor(rand() * skinCols.length)];
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
    const pants = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 }),
    );
    pants.position.y = 0.32;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.55, 4, 10), shirtMat);
    body.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skinMat);
    head.position.y = 1.56;
    g.add(pants, body, head);
    // lengan + tangan (pivot bahu, diayun saat jalan)
    function arm(side: number): THREE.Group {
      const shoulder = new THREE.Group();
      shoulder.position.set(0.22 * side, 1.28, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.3, 4, 8), shirtMat);
      upper.position.y = -0.2;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
      hand.position.y = -0.42;
      shoulder.add(upper, hand);
      return shoulder;
    }
    const armL = arm(-1);
    const armR = arm(1);
    g.add(armL, armR);
    const nameLb = makeLabel(def.name, { scale: 0.0018 });
    nameLb.position.set(0, 1.95, 0);
    g.add(nameLb);
    shadowed(g);
    const s = 0.92 + rand() * 0.16;
    g.scale.setScalar(s);
    g.position.set(sx, 0, sz);
    group.add(g);
    npcs.push({
      g,
      armL,
      armR,
      tx: sx,
      tz: sz,
      speed: 0.8 + rand() * 0.6,
      wait: rand() * 2,
      phase: rand() * 6.28,
      yard,
      yardIdx: 0,
    });
  }
  // warga jalan di TROTOAR selatan (z 11.1..11.8), bukan di tengah jalan
  function walkTarget(): [number, number] {
    for (let i = 0; i < 8; i++) {
      const x = -7.2 + rand() * 14.4;
      const z = 11.25 + rand() * 0.35;
      if (Math.hypot(x + 6.5, z - 11.45) < 0.6 || Math.hypot(x - 6.5, z - 11.45) < 0.6) continue;
      return [x, z];
    }
    return [0, 11.4];
  }
  spawnNpc(-5, 11.4, null, 0);
  spawnNpc(3, 11.4, null, 1);
  spawnNpc(0, 11.3, null, 2);
  spawnNpc(5.5, 11.4, null, 3);
  spawnNpc(-3, 5.2, [[-3, 5.2], [-4.5, 6.5], [-2, 6.8]], 4);
  spawnNpc(4.5, 5.2, [[4.5, 5.2], [6, 6.5], [4, 6.8]], 5);
  function getNpcs(): NpcInfo[] {
    return npcs.map((n, i) => ({ def: FIELD_NPCS[i % FIELD_NPCS.length], pos: n.g.position }));
  }

  // ---------------------------------------------------------------- mobil
  interface Car {
    g: THREE.Group;
    wheels: THREE.Group[];
    dir: 1 | -1;
    speed: number;
  }
  const cars: Car[] = [];
  const carBeams: THREE.Sprite[] = [];
  function spawnCar(color: number, laneZ: number, dir: 1 | -1, speed: number, startX: number, register = true): Car {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
    const bodyM = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.62, 1.1), bodyMat);
    bodyM.position.y = 0.65;
    bodyM.castShadow = true;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.5, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.6 }),
    );
    cabin.position.set(-0.15, 1.2, 0);
    cabin.castShadow = true;
    g.add(bodyM, cabin);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const wheels: THREE.Group[] = [];
    for (const [wx, wz] of [[-0.95, -0.53], [0.95, -0.53], [-0.95, 0.53], [0.95, 0.53]] as Array<[number, number]>) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.3, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14), tireMat);
      tire.rotation.x = Math.PI / 2;
      pivot.add(tire);
      g.add(pivot);
      wheels.push(pivot);
    }
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (const wz of [-0.35, 0.35]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.14), headMat);
      h.position.set(1.47, 0.65, wz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.14), tailMat);
      tl.position.set(-1.47, 0.65, wz);
      g.add(h, tl);
    }
    const beam = glow(0xfff7cc, 0.8);
    beam.position.set(1.7, 0.65, 0);
    beam.visible = true;
    g.add(beam);
    carBeams.push(beam);
    if (dir === -1) g.rotation.y = Math.PI;
    g.position.set(startX, 0, laneZ);
    group.add(g);
    const car: Car = { g, wheels, dir, speed };
    if (register) cars.push(car);
    return car;
  }
  spawnCar(0xdc2626, 10.1, 1, 5.0, -8.5);
  spawnCar(0x2563eb, 8.3, -1, 6.5, 8.5);
  // mobil sirkuit lab → kota (tidak ping-pong, ikut waypoint)
  const loopCar = spawnCar(0x16a34a, 10.1, 1, 4.2, -2.0, false);
  const loopCar2 = spawnCar(0xf59e0b, 10.1, 1, 4.2, -0.9, false);
  loopCar2.g.position.z = 9.0;
  loopCar2.g.rotation.y = Math.PI / 2;
  const loopPath: Array<[number, number]> = [
    [-7.5, 10.1], [0.3, 10.1],
    [0.3, 40.8], [0.3, 41.8],
    [-0.9, 41.8], [-0.9, 10.1],
    [-0.9, 8.3], [-7.5, 8.3],
    [-8.3, 8.3], [-8.3, 10.1],
  ];
  let loopIdx = 1;
  let loopIdx2 = 6;
  // arah gerak nyata tiap mobil (ikuti gerakan, bukan target) + posisi terakhir
  const legAx: Array<"x" | "z"> = ["x", "x", "x", "z"];
  const legDir: Array<1 | -1> = [1, -1, 1, -1];
  const lastPX = [-8.5, 8.5, -2.0, -0.9];
  const lastPZ = [10.1, 8.3, 10.1, 9.0];
  // identitas lajur beku saat belok (klaim 2 lajur selama menikung agar tak diseruduk)
  const frzAx: Array<"x" | "z"> = ["x", "x", "x", "z"];
  const frzDir: Array<1 | -1> = [1, -1, 1, -1];
  const frzLane = [10.1, 8.3, 10.1, -0.9];
  const frzOn = [false, false, false, false];

  // ---------------------------------------------------------------- API
  const segOn: Record<string, boolean> = {};
  for (const p of pulses) segOn[p.key] = true;

  function setCaseVisual(caseId: string, fixed: boolean): void {
    // reset semua ke normal
    setLed(odcLed, true);
    setLed(odp1.led, true);
    setLed(odp2.led, true);
    setLed(houseA.led, true);
    setLed(houseB.led, true);
    setLed(houseC.led, true);
    setLed(houseD.led, true);
    setLed(kantorLed, true);
    for (const k of Object.keys(segOn)) segOn[k] = true;
    for (let i = 0; i < 4; i++) {
      (closurePorts[i].material as THREE.MeshStandardMaterial).emissive.set(portCols[i]);
    }
    odp2Joint.visible = true;
    setBreakReveal(false);
    setOdp2Leak(false);
    if (fixed) return;
    if (caseId === "drop-putus") {
      setLed(houseC.led, false);
      segOn.dropC = false;
    } else if (caseId === "odp-loss") {
      setLed(odp2.led, false);
      odp2Joint.visible = false;
    } else if (caseId === "mm-core") {
      setLed(kantorLed, false);
      segOn.mm1 = false;
      segOn.mm2 = false;
      (closurePorts[2].material as THREE.MeshStandardMaterial).emissive.set(0xef4444);
    }
  }

  function setBreakReveal(on: boolean): void {
    breakGlow.visible = on;
    breakLabel.visible = on;
    group.traverse((o) => {
      if (o.userData.isDangle) o.visible = on;
    });
  }
  function setOdp2Leak(on: boolean): void {
    odp2Leak.visible = on;
  }
  function setClosureGlow(on: boolean): void {
    closureGlow.visible = on;
  }
  function setToolboxVisible(tool: ToolId, vis: boolean): void {
    if (tool === "vfl") tbVfl.visible = vis;
    else if (tool === "opm") tbOpm.visible = vis;
  }
  let nightField = true;
  function setNightField(on: boolean): void {
    nightField = on;
    lampLight1.visible = on;
    lampLight2.visible = on;
    lampHeadMat.color.set(on ? 0xfef3c7 : 0x8a8f98);
    for (const h of lampHalos) h.visible = on;
    for (const p of lampPools) p.visible = on;
    for (const b of carBeams) b.visible = on;
    for (const b of extraBeams) b.visible = on;
    bldgWinMat.emissiveIntensity = on ? 1.6 : 0;
  }

  const mkStation = (
    id: StationId,
    x: number,
    z: number,
    r: number,
    cam: [number, number, number],
    look: [number, number, number],
    tag?: string,
  ): StationDef => ({
    id,
    stepNo: 0,
    pos: new THREE.Vector3(x, 0, z),
    r,
    camPos: new THREE.Vector3(...cam),
    camLook: new THREE.Vector3(...look),
    ...(tag ? { tag } : {}),
  });

  const stations: StationDef[] = [
    mkStation("toolbox", 2.2, 6.0, 1.2, [2.2, 1.9, 4.6], [2.2, 0.8, 6.0]),
    mkStation("odc", -4, 11.4, 1.3, [-4, 2.0, 10.0], [-4, 1.0, 12.5]),
    mkStation("odp1", -3.5, 15.9, 1.2, [-3.5, 2.8, 14.4], [-3.5, 2.1, 17]),
    mkStation("odp2", 3.0, 15.9, 1.3, [2.2, 2.7, 15.0], [3.5, 2.0, 17]),
    mkStation("closure", 6.2, 13.4, 1.2, [5.2, 2.2, 12.2], [6.2, 1.5, 14.5]),
    mkStation("houseA", -6.1, 22.6, 1.3, [-6.1, 2.0, 21.2], [-6.1, 1.1, 24]),
    mkStation("houseB", -3.4, 24.1, 1.3, [-3.4, 2.0, 22.7], [-3.4, 1.1, 25.5]),
    mkStation("houseC", 3.4, 24.1, 1.3, [3.4, 2.0, 22.7], [3.4, 1.1, 25.5]),
    mkStation("houseD", 6.1, 22.6, 1.3, [6.1, 2.0, 21.2], [6.1, 1.1, 24]),
    mkStation("houseA", -6.0, 24.1, 1.4, [-6.1, 2.2, 21.5], [-6.1, 0.8, 24], "indoor"),
    mkStation("houseB", -3.3, 25.6, 1.4, [-3.4, 2.2, 23.0], [-3.4, 0.8, 25.5], "indoor"),
    mkStation("houseC", 3.5, 25.6, 1.4, [3.4, 2.2, 23.0], [3.4, 0.8, 25.5], "indoor"),
    mkStation("houseD", 6.2, 24.1, 1.4, [6.1, 2.2, 21.5], [6.1, 0.8, 24], "indoor"),
  ];

  const tmpV = new THREE.Vector3();
  return {
    group,
    stations,
    colliders: [
      { minX: -8.4, maxX: -7.6, minZ: 5.6, maxZ: 7.6 }, // pagar barat utara
      { minX: -8.4, maxX: -7.6, minZ: 10.8, maxZ: 30.2 }, // pagar barat selatan
      { minX: 7.6, maxX: 8.4, minZ: 4.4, maxZ: 7.6 }, // pagar timur utara
      { minX: 7.6, maxX: 8.4, minZ: 10.8, maxZ: 30.2 }, // pagar timur selatan
      { minX: -8.4, maxX: -1.0, minZ: 29.6, maxZ: 30.4 }, // pagar selatan barat
      { minX: 2.0, maxX: 8.4, minZ: 29.6, maxZ: 30.4 }, // pagar selatan timur
      { minX: -1.35, maxX: -1.05, minZ: 29.85, maxZ: 30.15 }, // tiang gerbang barat
      { minX: 2.05, maxX: 2.35, minZ: 29.85, maxZ: 30.15 }, // tiang gerbang timur
      { minX: -4.7, maxX: -3.3, minZ: 12.0, maxZ: 13.0 }, // ODC
      { minX: -3.75, maxX: -3.25, minZ: 16.75, maxZ: 17.25 }, // tiang ODP-1
      { minX: 3.25, maxX: 3.75, minZ: 16.75, maxZ: 17.25 }, // tiang ODP-2
      { minX: 5.95, maxX: 6.45, minZ: 14.25, maxZ: 14.75 }, // tiang closure
      ...houseColliders,
      ...backColliders,
      { minX: 4.6, maxX: 8.0, minZ: 25.9, maxZ: 28.5 }, // kantor
      { minX: 1.75, maxX: 2.65, minZ: 5.7, maxZ: 6.3 }, // kotak alat
      { minX: -3.15, maxX: -2.85, minZ: 6.25, maxZ: 6.55 }, // tiang lampu barat
      { minX: 2.45, maxX: 2.75, minZ: 6.25, maxZ: 6.55 }, // tiang lampu timur
      { minX: -2.05, maxX: -1.75, minZ: 12.15, maxZ: 12.45 }, // tiang lampu cabang
      ...treeColliders,
    ],
    setCaseVisual,
    setToolboxVisible,
    setBreakReveal,
    setOdp2Leak,
    setClosureGlow,
    setNightField,
    getNpcs,
    updateAmbient: (t: number, dt: number, px: number, pz: number) => {
      // sembunyikan atap rumah yang sedang dimasuki (tampak boneka)
      for (const h of houseRoofs) {
        h.mesh.visible = !(px >= h.minX && px <= h.maxX && pz >= h.minZ && pz <= h.maxZ);
      }
      const step = Math.min(dt, 0.05);
      for (const seg of pulses) {
        const on = segOn[seg.key] !== false;
        for (const m of seg.meshes) {
          m.visible = on;
          if (!on) continue;
          const u = (t * 1.6 / seg.len + (m.userData.off as number)) % 1;
          seg.curve.getPointAt(u, tmpV);
          m.position.copy(tmpV);
        }
      }
      // kedip LED merah (fault)
      const blink = Math.sin(t * 6) > 0 ? 2.4 : 0.7;
      for (const led of [odp2.led, houseC.led, kantorLed]) {
        const mat = led.material as THREE.MeshStandardMaterial;
        if (mat.emissive.getHex() === 0xef4444) mat.emissiveIntensity = blink;
      }
      lampLight1.intensity = nightField ? 14 + Math.sin(t * 9.1) * 0.5 : 0;
      lampLight2.intensity = nightField ? 14 + Math.sin(t * 8.3 + 2) * 0.5 : 0;
      // NPC jalan santai
      for (const n of npcs) {
        if (n.wait > 0) {
          n.wait -= step;
          if (n.wait <= 0) {
            if (n.yard) {
              n.yardIdx = (n.yardIdx + 1) % n.yard.length;
              const wp = n.yard[n.yardIdx];
              n.tx = wp[0];
              n.tz = wp[1];
            } else {
              const wp = walkTarget();
              n.tx = wp[0];
              n.tz = wp[1];
            }
          }
          continue;
        }
        const dx = n.tx - n.g.position.x;
        const dz = n.tz - n.g.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.25) {
          n.wait = 1 + rand() * 3;
          continue;
        }
        const vx = (dx / d) * n.speed * step;
        const vz = (dz / d) * n.speed * step;
        n.g.position.x += vx;
        n.g.position.z += vz;
        n.g.rotation.y = Math.atan2(dx, dz);
        n.g.position.y = Math.abs(Math.sin(t * 7 * n.speed + n.phase)) * 0.045;
      }
      // ayun lengan semua warga
      for (const n of npcs) {
        const sw = Math.sin(t * 7 * n.speed + n.phase) * (n.wait > 0 ? 0.12 : 0.55);
        n.armL.rotation.x = sw;
        n.armR.rotation.x = -sw;
      }
      // lampu lalu lintas: hijau barat-timur 8 dtk, kuning 2 dtk, hijau cabang 8 dtk, kuning 2 dtk
      const cyc = t % 20;
      const ewGo = cyc < 8;
      const ewYelOn = cyc >= 8 && cyc < 10;
      const brGo = cyc >= 10 && cyc < 18;
      const brYelOn = cyc >= 18;
      ewGrn.emissiveIntensity = ewGo ? 2.6 : 0.06;
      ewYel.emissiveIntensity = ewYelOn ? 2.6 : 0.06;
      ewRed.emissiveIntensity = !ewGo && !ewYelOn ? 2.6 : 0.06;
      brGrn.emissiveIntensity = brGo ? 2.6 : 0.06;
      brYel.emissiveIntensity = brYelOn ? 2.6 : 0.06;
      brRed.emissiveIntensity = !brGo && !brYelOn ? 2.6 : 0.06;
      const pingE = cars[0];
      const loopIdxOf = (li: number): number => (li === 0 ? loopIdx : loopIdx2);
      const loopEastOf = (li: number): boolean => {
        const car = li === 0 ? loopCar : loopCar2;
        const wp = loopPath[loopIdxOf(li)];
        const dx = wp[0] - car.g.position.x;
        const dz = wp[1] - car.g.position.z;
        return Math.abs(dx) > Math.abs(dz) && dx > 0;
      };
      // posisi tentatif 4 mobil (lampu dulu, ikut-mengikuti sesudahnya)
      const tent = [
        { x: cars[0].g.position.x, z: cars[0].g.position.z },
        { x: cars[1].g.position.x, z: cars[1].g.position.z },
        { x: loopCar.g.position.x, z: loopCar.g.position.z },
        { x: loopCar2.g.position.x, z: loopCar2.g.position.z },
      ];
      // mobil mondar-mandir (patuh lampu: berhenti di garis henti saat kuning/merah)
      for (let ci = 0; ci < 2; ci++) {
        const c = cars[ci];
        let nx = c.g.position.x + c.dir * c.speed * step;
        if (!ewGo) {
          if (c.dir === 1) {
            const slotTaken =
              (loopEastOf(0) && Math.abs(loopCar.g.position.x + 3.2) < 2.0) ||
              (loopEastOf(1) && Math.abs(loopCar2.g.position.x + 3.2) < 2.0);
            const stop = slotTaken ? -7.1 : -3.2;
            if (c.g.position.x < stop + 0.001 && nx >= stop) nx = stop;
          } else if (c.g.position.x > 2.4 - 0.001 && nx <= 2.4) {
            nx = 2.4;
          }
        }
        if (nx > 14.8) nx = -14.8;
        else if (nx < -14.8) nx = 14.8;
        tent[ci].x = nx;
      }
      // bis + motor jalan belakang (tanpa lampu, putar di ujung)
      for (const c of backCars) {
        c.g.position.x += c.dir * c.speed * step;
        if (c.g.position.x > 17.5) c.g.position.x = -17.5;
        else if (c.g.position.x < -17.5) c.g.position.x = 17.5;
        for (const w of c.wheels) w.rotation.z -= (c.speed * step) / c.wheelR;
      }
      // mobil sirkuit: tentatif setelah patuh lampu
      const loopD: Array<{ dx: number; dz: number; moved: boolean }> = [
        { dx: 0, dz: 1, moved: false },
        { dx: 0, dz: 1, moved: false },
      ];
      for (const li of [0, 1]) {
        const car = li === 0 ? loopCar : loopCar2;
        const wp = loopPath[loopIdxOf(li)];
        const dx = wp[0] - car.g.position.x;
        const dz = wp[1] - car.g.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.25) {
          if (li === 0) loopIdx = (loopIdx + 1) % loopPath.length;
          else loopIdx2 = (loopIdx2 + 1) % loopPath.length;
        } else {
          let sx = (dx / d) * car.speed * step;
          let sz = (dz / d) * car.speed * step;
          // koreksi lateral: cepat kembali ke garis lajur setelah belok
          if (d > 1.0) {
            const k = Math.min(1, step * 4);
            if (Math.abs(dx) > Math.abs(dz)) sz += (wp[1] - car.g.position.z) * k;
            else sx += (wp[0] - car.g.position.x) * k;
          }
          const px = car.g.position.x;
          const pz = car.g.position.z;
          const eastLeg = Math.abs(dx) > Math.abs(dz) && dx > 0;
          const westLeg = Math.abs(dx) > Math.abs(dz) && dx < 0;
          const northLeg = Math.abs(dz) >= Math.abs(dx) && dz < 0;
          if (!ewGo && eastLeg) {
            const oi = li === 0 ? 1 : 0;
            const other = li === 0 ? loopCar2 : loopCar;
            const slotTaken =
              Math.abs(pingE.g.position.x + 3.2) < 2.0 ||
              (loopEastOf(oi) && Math.abs(other.g.position.x + 3.2) < 2.0);
            const stop = slotTaken ? -7.1 : -3.2;
            if (px < stop + 0.001 && px + sx >= stop) {
              sx = stop - px;
              sz = 0;
            }
          } else if (!ewGo && westLeg) {
            if (px > 2.4 - 0.001 && px + sx <= 2.4) {
              sx = 2.4 - px;
              sz = 0;
            }
          } else if (!brGo && northLeg && px > -1.6 && px < 0.8) {
            const other = li === 0 ? loopCar2 : loopCar;
            const ow = loopPath[loopIdxOf(li === 0 ? 1 : 0)];
            const odx = ow[0] - other.g.position.x;
            const odz = ow[1] - other.g.position.z;
            const otherNorth =
              Math.abs(odz) >= Math.abs(odx) && odz < 0 && Math.abs(other.g.position.z - 13.7) < 2.6;
            const stop = otherNorth ? 17.6 : 13.7;
            if (pz > stop - 0.001 && pz + sz <= stop) {
              sz = stop - pz;
              sx = 0;
            }
          }
          tent[2 + li].x = px + sx;
          tent[2 + li].z = pz + sz;
          loopD[li] = { dx, dz, moved: true };
        }
      }
      // ikut-mengikuti: mobil sejalur searah jaga jarak 3,4 m (tidak tembus)
      {
        const bodies = [cars[0], cars[1], loopCar, loopCar2];
        // tiap mobil: identitas lajur aktif + (saat belok) identitas beku lajur lama
        const ids: Array<Array<{ ax: "x" | "z"; dir: 1 | -1; lane: number }>> = [0, 1, 2, 3].map((i) => {
          const live = {
            ax: legAx[i],
            dir: legDir[i],
            lane: legAx[i] === "x" ? bodies[i].g.position.z : bodies[i].g.position.x,
          };
          if (frzOn[i] && (frzAx[i] !== live.ax || frzDir[i] !== live.dir)) {
            return [live, { ax: frzAx[i], dir: frzDir[i], lane: frzLane[i] }];
          }
          return [live];
        });
        const GAP = 3.4;
        const startPos = (i: number, ax: "x" | "z"): number =>
          ax === "x" ? bodies[i].g.position.x : bodies[i].g.position.z;
        for (const ax of ["x", "z"] as const) {
          for (const dir of [1, -1] as const) {
            const grp = [0, 1, 2, 3]
              .map((i) => ({ i, id: ids[i].find((k) => k.ax === ax && k.dir === dir) }))
              .filter((m) => m.id !== undefined)
              .map((m) => ({ i: m.i, lane: (m.id as { lane: number }).lane }));
            grp.sort((a, b) => startPos(b.i, ax) * dir - startPos(a.i, ax) * dir);
            for (const m of grp) {
              const si = startPos(m.i, ax);
              let ti = ax === "x" ? tent[m.i].x : tent[m.i].z;
              for (const o of grp) {
                if (m.i === o.i) continue;
                if (Math.abs(m.lane - o.lane) > 0.75) continue;
                const tj = ax === "x" ? tent[o.i].x : tent[o.i].z;
                const ahead = (tj - si) * dir;
                if (ahead > -0.01) {
                  const need = tj - dir * GAP;
                  if (dir === 1) {
                    if (need > si && ti > need) ti = need;
                    else if (need <= si && ti > si) ti = si;
                  } else {
                    if (need < si && ti < need) ti = need;
                    else if (need >= si && ti < si) ti = si;
                  }
                }
              }
              if (ax === "x") tent[m.i].x = ti;
              else tent[m.i].z = ti;
            }
          }
        }
      }
      // terapkan posisi final + putar roda sesuai gerak nyata
      for (let ci = 0; ci < 2; ci++) {
        const c = cars[ci];
        const moved = tent[ci].x - c.g.position.x;
        c.g.position.x = tent[ci].x;
        for (const w of c.wheels) w.rotation.z -= Math.abs(moved) / 0.3;
      }
      for (const li of [0, 1]) {
        const car = li === 0 ? loopCar : loopCar2;
        const fx = tent[2 + li].x - car.g.position.x;
        const fz = tent[2 + li].z - car.g.position.z;
        car.g.position.x = tent[2 + li].x;
        car.g.position.z = tent[2 + li].z;
        if (loopD[li].moved) {
          const targetYaw = Math.atan2(-loopD[li].dz, loopD[li].dx);
          let dy = targetYaw - car.g.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          car.g.rotation.y += dy * Math.min(1, step * 4);
        }
        for (const w of car.wheels) w.rotation.z -= Math.hypot(fx, fz) / 0.3;
      }
      // rekam arah gerak nyata + bekukan identitas lajur saat dekat tikungan
      {
        const bodies = [cars[0], cars[1], loopCar, loopCar2];
        for (let i = 0; i < 4; i++) {
          const nx = bodies[i].g.position.x;
          const nz = bodies[i].g.position.z;
          const mdx = nx - lastPX[i];
          const mdz = nz - lastPZ[i];
          if (Math.hypot(mdx, mdz) > 0.005) {
            legAx[i] = Math.abs(mdx) > Math.abs(mdz) ? "x" : "z";
            const along = legAx[i] === "x" ? mdx : mdz;
            legDir[i] = along > 0 ? 1 : -1;
          }
          lastPX[i] = nx;
          lastPZ[i] = nz;
        }
        for (const li of [0, 1]) {
          const car = li === 0 ? loopCar : loopCar2;
          const wp = loopPath[loopIdxOf(li)];
          const dc = Math.hypot(wp[0] - car.g.position.x, wp[1] - car.g.position.z);
          const i = 2 + li;
          if (dc > 2.5) {
            frzAx[i] = legAx[i];
            frzDir[i] = legDir[i];
            frzLane[i] = legAx[i] === "x" ? car.g.position.z : car.g.position.x;
            frzOn[i] = false;
          } else {
            frzOn[i] = true;
          }
        }
      }
    },
  };
}
