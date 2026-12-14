// Distrik warga: jalan raya + perempatan, gedung tinggi, balai warga
// (ruang istirahat, ruang chill, gym), kaki lima, hujan, siang/malam.
import * as THREE from "three";
import type { StationId } from "@/lib/fiber-data";
import { DISTRICT_NPCS } from "@/lib/npc-data";
import { makeLabel, shadowed } from "@/lib/three-utils";
import type { StationDef } from "@/lib/splice-lab/world";
import type { NpcInfo } from "./fieldWorld";

export interface DistrictRefs {
  group: THREE.Group;
  stations: StationDef[];
  colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  updateAmbient: (t: number, dt: number, px: number, pz: number) => void;
  setNight: (on: boolean) => void;
  setRain: (on: boolean) => void;
  /** Ganti channel TV, mengembalikan indeks channel. */
  cycleTv: () => number;
  tvNames: string[];
  /** Daftar warga kota + posisi live untuk dialog. */
  getNpcs: () => NpcInfo[];
}

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

export function buildDistrict(): DistrictRefs {
  const group = new THREE.Group();
  const colliders: Box[] = [];
  const box = (minX: number, maxX: number, minZ: number, maxZ: number): void => {
    colliders.push({ minX, maxX, minZ, maxZ });
  };

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe7dcc3, roughness: 0.85 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xb9c2c9, roughness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x23272f, roughness: 0.95 });
  const walkMat = new THREE.MeshStandardMaterial({ color: 0x707880, roughness: 0.95 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });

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
  const rand = mulberry32(43);

  // ---------------------------------------------------------------- tanah
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 36),
    new THREE.MeshStandardMaterial({ color: 0x16331e, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(1, -0.008, 47);
  ground.receiveShadow = true;
  group.add(ground);

  // ------------------------------------------------- jalan raya + simpang
  const hwy = new THREE.Mesh(new THREE.BoxGeometry(40, 0.02, 6), roadMat);
  hwy.position.set(1, 0.005, 43);
  hwy.receiveShadow = true;
  group.add(hwy);
  const roadNS = new THREE.Mesh(new THREE.BoxGeometry(4, 0.02, 35.5), roadMat);
  roadNS.position.set(10, 0.007, 47);
  roadNS.receiveShadow = true;
  group.add(roadNS);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
  for (let x = -18; x <= 20; x += 2) {
    if (x > 6.4 && x < 13.6) continue; // area perempatan
    if (x > -2.6 && x < 1.8) continue; // mulut cabang dari lab
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.025, 0.12), dashMat);
    dash.position.set(x, 0.017, 43);
    group.add(dash);
  }
  // lanjutan cabang pertigaan lab → jalan raya kota (x -1.5..0.7)
  const branchD = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.02, 13), roadMat);
  branchD.position.set(-0.4, 0.007, 36.5);
  branchD.receiveShadow = true;
  group.add(branchD);
  for (let z = 31; z <= 39; z += 2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.7), dashMat);
    dash.position.set(-0.4, 0.019, z);
    group.add(dash);
  }
  // garis stop di mulut jalan raya
  const stopBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.022, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
  );
  stopBar.position.set(-0.4, 0.018, 39.6);
  group.add(stopBar);
  // lanjutan jalur pejalan kaki lab → kota (x 0.8..2.0)
  const footD = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.03, 9.1),
    new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.95 }),
  );
  footD.position.set(1.4, 0.008, 34.55);
  footD.receiveShadow = true;
  group.add(footD);
  const jLabelD = makeLabel("JL. LAB → KOTA", { scale: 0.0026 });
  jLabelD.position.set(-0.4, 3.4, 36);
  group.add(jLabelD);
  for (let z = 30.5; z <= 63.5; z += 2) {
    if (z > 38.9 && z < 47.1) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.8), dashMat);
    dash.position.set(10, 0.019, z);
    group.add(dash);
  }
  // zebra cross 4 sisi perempatan
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let i = 0; i < 5; i++) {
    for (const zx of [7.0, 13.0]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.45), zebraMat);
      s.position.set(zx, 0.017, 40.7 + i * 0.92);
      group.add(s);
    }
  }
  for (let i = 0; i < 6; i++) {
    for (const zz of [39.0, 47.0]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.7), zebraMat);
      s.position.set(8.7 + i * 0.65, 0.02, zz);
      group.add(s);
    }
  }
  // trotoar
  for (const wz of [39.1, 46.9]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(40, 0.03, 1.6), walkMat);
    w.position.set(1, 0.008, wz);
    w.receiveShadow = true;
    group.add(w);
  }
  const jLabel = makeLabel("PEREMPATAN JL. RAYA FIBER", { scale: 0.0028 });
  jLabel.position.set(10, 4.6, 43);
  group.add(jLabel);

  // ------------------------------------------------- lampu lalu lintas
  const tlG = new THREE.Group();
  tlG.position.set(7.4, 0, 46.9);
  const tlPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 8), poleMat);
  tlPole.position.y = 1.6;
  tlPole.castShadow = true;
  const tlHead = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.24), darkMat);
  tlHead.position.y = 3.4;
  tlG.add(tlPole, tlHead);
  const tlCols = [0xef4444, 0xeab308, 0x22c55e];
  const tlLamps: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: tlCols[i], emissiveIntensity: 0.15 }),
    );
    lamp.position.set(0, 3.68 - i * 0.28, -0.13);
    tlG.add(lamp);
    tlLamps.push(lamp);
  }
  group.add(tlG);
  box(7.2, 7.6, 46.7, 47.1);

  // ------------------------------------------------- pagar distrik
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
  fenceRun(-19, 30, -8, 30);
  fenceRun(12, 30, 21, 30);
  fenceRun(-19, 30, -19, 64);
  fenceRun(21, 30, 21, 64);
  fenceRun(-19, 64, 21, 64);
  box(-19.4, -18.6, 29.6, 64.4);
  box(20.6, 21.4, 29.6, 64.4);
  box(-19.4, 21.4, 63.6, 64.4);
  box(-19.4, -8, 29.8, 30.2);
  box(12, 21.4, 29.8, 30.2);

  // ------------------------------------------------- balai warga
  const balai = new THREE.Group();
  group.add(balai);
  function wall(w: number, h: number, d: number, x: number, y: number, z: number): void {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    balai.add(m);
  }
  // dinding depan per ruang (pintu selebar 1,4 m)
  const frontSegs: Array<[number, number]> = [
    [-16, -14.7], [-13.3, -12],
    [-12, -10.7], [-9.3, -8],
    [-8, -6.7], [-5.3, -4],
  ];
  for (const [a, b] of frontSegs) {
    wall(b - a, 3.0, 0.2, (a + b) / 2, 1.5, 32);
    box(a, b, 31.9, 32.1);
  }
  wall(0.2, 3.0, 7.2, -16, 1.5, 35.5);
  box(-16.1, -15.9, 31.9, 39.1);
  wall(0.2, 3.0, 7.2, -4, 1.5, 35.5);
  box(-4.1, -3.9, 31.9, 39.1);
  wall(12.4, 3.0, 0.2, -10, 1.5, 39);
  box(-16.2, -3.8, 38.9, 39.1);
  wall(0.2, 3.0, 7, -12, 1.5, 35.5);
  box(-12.1, -11.9, 32, 39);
  wall(0.2, 3.0, 7, -8, 1.5, 35.5);
  box(-8.1, -7.9, 32, 39);
  // kusen pintu (lubang 2,5 m agar kamera third-person tidak terhalang)
  for (const dx of [-14, -10, -6]) {
    for (const px of [dx - 0.72, dx + 0.72]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.5, 0.24), woodMat);
      post.position.set(px, 1.25, 32);
      balai.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.24), woodMat);
    lintel.position.set(dx, 2.57, 32);
    balai.add(lintel);
  }
  // dak
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(12.8, 0.25, 7.6),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9 }),
  );
  slab.position.set(-10, 3.12, 35.5);
  slab.castShadow = true;
  balai.add(slab);
  // lantai keramik
  const balaiFloor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.04, 7), floorMat);
  balaiFloor.position.set(-10, 0.005, 35.5);
  balaiFloor.receiveShadow = true;
  balai.add(balaiFloor);
  const balaiLabel = makeLabel("BALAI WARGA", { scale: 0.0034 });
  balaiLabel.position.set(-10, 4.15, 32);
  group.add(balaiLabel);
  for (const [rx, tag] of [[-14, "ISTIRAHAT"], [-10, "CHILL"], [-6, "GYM"]] as Array<[number, string]>) {
    const lb = makeLabel(tag, { scale: 0.0024 });
    lb.position.set(rx, 2.9, 31.7);
    group.add(lb);
  }
  // lampu plafon tiap ruang (selalu nyala)
  const ceilMat = new THREE.MeshBasicMaterial({ color: 0xfff6e0 });
  for (const rx of [-14, -10, -6]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.6), ceilMat);
    panel.position.set(rx, 2.96, 35.5);
    balai.add(panel);
    const pl = new THREE.PointLight(0xfff1d6, 7, 8, 1.8);
    pl.position.set(rx, 2.7, 35.5);
    balai.add(pl);
  }

  // ------------------------------------------------- ruang istirahat
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.9 });
  const sofaCush = new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.9 });
  const sofaG = new THREE.Group();
  sofaG.position.set(-14.9, 0, 35.5);
  const sBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.35, 2.0), sofaMat);
  sBase.position.y = 0.25;
  const sBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 2.0), sofaMat);
  sBack.position.set(-0.36, 0.55, 0);
  sofaG.add(sBase, sBack);
  for (const az of [-0.89, 0.89]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.25, 0.22), sofaMat);
    arm.position.set(0, 0.55, az);
    sofaG.add(arm);
  }
  for (const cz of [-0.45, 0.45]) {
    const cu = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.8), sofaCush);
    cu.position.set(0.05, 0.48, cz);
    sofaG.add(cu);
  }
  shadowed(sofaG);
  group.add(sofaG);
  box(-15.45, -14.35, 34.4, 36.6);
  // meja kopi
  const tableG = new THREE.Group();
  tableG.position.set(-13.2, 0, 35.5);
  const tTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 1.1), woodMat);
  tTop.position.y = 0.4;
  tTop.castShadow = true;
  tableG.add(tTop);
  for (const [lx, lz] of [[-0.22, -0.48], [0.22, -0.48], [-0.22, 0.48], [0.22, 0.48]] as Array<[number, number]>) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.37, 0.06), woodMat);
    leg.position.set(lx, 0.185, lz);
    tableG.add(leg);
  }
  group.add(tableG);
  box(-13.55, -12.85, 34.9, 36.1);
  // karpet
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.2, 24),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 1 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-14, 0.03, 35.5);
  group.add(rug);
  // TV + meja konsol
  const tvNames = ["CH1 Berita Fiber", "CH2 Olahraga", "CH3 Musik"];
  const tvCanvas = document.createElement("canvas");
  tvCanvas.width = 256;
  tvCanvas.height = 160;
  const tvCtx = tvCanvas.getContext("2d");
  if (!tvCtx) throw new Error("Canvas 2D tidak tersedia");
  let tvChannel = 0;
  const tvBg = ["#0ea5e9", "#16a34a", "#9333ea"];
  function drawTv(): void {
    if (!tvCtx) return;
    tvCtx.fillStyle = tvBg[tvChannel];
    tvCtx.fillRect(0, 0, 256, 160);
    tvCtx.fillStyle = "rgba(255,255,255,0.85)";
    tvCtx.fillRect(20, 24, 216, 84);
    tvCtx.fillStyle = "#0f172a";
    tvCtx.font = "bold 22px sans-serif";
    tvCtx.textAlign = "center";
    tvCtx.fillText("FIBER TV", 128, 58);
    tvCtx.font = "bold 17px sans-serif";
    tvCtx.fillText(tvNames[tvChannel], 128, 88);
    tvCtx.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < 160; y += 4) tvCtx.fillRect(0, y, 256, 1);
  }
  drawTv();
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  const console_ = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 1.5), woodMat);
  console_.position.set(-12.4, 0.225, 35.5);
  console_.castShadow = true;
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 1.6), darkMat);
  tvFrame.position.set(-12.32, 0.95, 35.5);
  tvFrame.castShadow = true;
  const tvScreenMat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: 0xffffff,
    emissiveMap: tvTex,
    emissiveIntensity: 1.3,
    roughness: 0.4,
  });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.88), tvScreenMat);
  tvScreen.rotation.y = -Math.PI / 2;
  tvScreen.position.set(-12.37, 0.95, 35.5);
  group.add(console_, tvFrame, tvScreen);
  box(-12.7, -12.1, 34.7, 36.3);
  // dispenser
  const dispG = new THREE.Group();
  dispG.position.set(-12.7, 0, 33.0);
  const dBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 1.1, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }),
  );
  dBody.position.y = 0.55;
  dBody.castShadow = true;
  const gallon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.42, 14),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, transparent: true, opacity: 0.75 }),
  );
  gallon.position.y = 1.32;
  const tapR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.05), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  tapR.position.set(-0.08, 0.82, 0.24);
  const tapB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.05), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
  tapB.position.set(0.08, 0.82, 0.24);
  dispG.add(dBody, gallon, tapR, tapB);
  group.add(dispG);
  box(-12.95, -12.45, 32.75, 33.25);

  // ------------------------------------------------- ruang chill
  // tenis meja
  const ppG = new THREE.Group();
  ppG.position.set(-10, 0, 36);
  const ppTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.06, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }),
  );
  ppTop.position.y = 0.76;
  ppTop.castShadow = true;
  ppG.add(ppTop);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.065, 2.6), lineMat);
  centerLine.position.y = 0.76;
  ppG.add(centerLine);
  for (const ex of [-0.72, 0.72]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.065, 2.6), lineMat);
    edge.position.set(ex, 0.76, 0);
    ppG.add(edge);
  }
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  net.position.y = 0.9;
  ppG.add(net);
  for (const nx of [-0.78, 0.78]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), darkMat);
    post.position.set(nx, 0.88, 0);
    ppG.add(post);
  }
  for (const [lx, lz] of [[-0.65, -1.15], [0.65, -1.15], [-0.65, 1.15], [0.65, 1.15]] as Array<[number, number]>) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.73, 0.07), darkMat);
    leg.position.set(lx, 0.365, lz);
    ppG.add(leg);
  }
  // bet + bola di atas meja
  for (const [bx, bz] of [[-0.4, -0.7], [0.35, 0.8]] as Array<[number, number]>) {
    const bet = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), woodMat);
    bet.position.set(bx, 0.81, bz);
    ppG.add(bet);
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
  ball.position.set(0.1, 0.82, -0.2);
  ppG.add(ball);
  group.add(ppG);
  box(-10.9, -9.1, 34.6, 37.4);
  // meja dingdong (arcade) ×2
  function arcade(x: number, title: string, screenBg: string): void {
    const g = new THREE.Group();
    g.position.set(x, 0, 38.4);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.7, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.5 }),
    );
    cab.position.y = 0.85;
    cab.castShadow = true;
    const cv = document.createElement("canvas");
    cv.width = 128;
    cv.height = 96;
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D tidak tersedia");
    ctx.fillStyle = screenBg;
    ctx.fillRect(0, 0, 128, 96);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, 64, 44);
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = "#fef08a";
    ctx.fillText("TEKAN E", 64, 70);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.2 }),
    );
    scr.position.set(0, 1.25, -0.31);
    scr.rotation.y = Math.PI;
    const panelM = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.3), darkMat);
    panelM.position.set(0, 0.92, -0.38);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8), darkMat);
    stick.position.set(-0.12, 1.0, -0.38);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    knob.position.set(-0.12, 1.07, -0.38);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0xeab308 }));
    btn.position.set(0.1, 0.97, -0.38);
    g.add(cab, scr, panelM, stick, knob, btn);
    group.add(g);
    box(x - 0.4, x + 0.4, 37.9, 38.75);
  }
  arcade(-11, "DINGDONG", "#0ea5e9");
  arcade(-9, "BALAP FIBER", "#16a34a");

  // ------------------------------------------------- ruang gym
  function treadmill(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 1.8), darkMat);
    base.position.y = 0.08;
    base.castShadow = true;
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.03, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }),
    );
    belt.position.set(0, 0.15, 0.05);
    g.add(base, belt);
    for (const px of [-0.3, 0.3]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), poleMat);
      post.position.set(px, 0.6, -0.85);
      g.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.05), poleMat);
    bar.position.set(0, 1.12, -0.85);
    const panelM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.08), darkMat);
    panelM.position.set(0, 1.28, -0.85);
    panelM.rotation.x = -0.3;
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x22d3ee, emissiveIntensity: 1.0 }),
    );
    scr.position.set(0, 1.29, -0.8);
    scr.rotation.x = -0.3;
    g.add(bar, panelM, scr);
    group.add(g);
    box(x - 0.4, x + 0.4, z - 0.95, z + 0.95);
  }
  treadmill(-7, 36.8);
  treadmill(-5.4, 36.8);
  // bench + barbel
  const benchG = new THREE.Group();
  benchG.position.set(-6, 0, 34.6);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 1.2), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 }));
  pad.position.y = 0.5;
  pad.castShadow = true;
  benchG.add(pad);
  for (const lz of [-0.45, 0.45]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), darkMat);
    leg.position.set(0, 0.225, lz);
    benchG.add(leg);
  }
  for (const px of [-0.55, 0.55]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.75, 0.07), poleMat);
    post.position.set(px, 0.375, -0.45);
    benchG.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 10), poleMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.78, -0.45);
  benchG.add(bar);
  for (const px of [-0.6, 0.6]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 16), darkMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.set(px, 0.78, -0.45);
    benchG.add(disc);
  }
  group.add(benchG);
  box(-6.8, -5.2, 33.85, 35.35);
  // rak dumbbell
  const rackG = new THREE.Group();
  rackG.position.set(-6, 0, 38.5);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.4), woodMat);
  shelf.position.y = 0.35;
  shelf.castShadow = true;
  rackG.add(shelf);
  for (const lx of [-0.7, 0.7]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.35), woodMat);
    leg.position.set(lx, 0.175, 0);
    rackG.add(leg);
  }
  const bellCols = [0x64748b, 0x475569, 0x1f2937];
  for (let i = 0; i < 3; i++) {
    const bx = -0.5 + i * 0.5;
    const r = 0.07 + i * 0.02;
    const bMat = new THREE.MeshStandardMaterial({ color: bellCols[i], roughness: 0.5, metalness: 0.4 });
    const bBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), bMat);
    bBar.rotation.x = Math.PI / 2;
    bBar.position.set(bx, 0.48, 0);
    rackG.add(bBar);
    for (const bz of [-0.13, 0.13]) {
      const head = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), bMat);
      head.position.set(bx, 0.48, bz);
      rackG.add(head);
    }
  }
  group.add(rackG);
  box(-6.9, -5.1, 38.2, 38.8);
  // cermin + matras
  const mirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 1.2, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.1, metalness: 0.8 }),
  );
  mirror.position.set(-4.15, 1.3, 36.5);
  group.add(mirror);
  const mat_ = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.03, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.9 }),
  );
  mat_.position.set(-7.2, 0.035, 33.5);
  group.add(mat_);

  // ------------------------------------------------- gedung tinggi
  const winCanvas = document.createElement("canvas");
  winCanvas.width = 128;
  winCanvas.height = 256;
  const winCtx = winCanvas.getContext("2d");
  if (!winCtx) throw new Error("Canvas 2D tidak tersedia");
  winCtx.fillStyle = "#0b1020";
  winCtx.fillRect(0, 0, 128, 256);
  for (let fy = 0; fy < 16; fy++) {
    for (let fx = 0; fx < 8; fx++) {
      const lit = rand() < 0.55;
      winCtx.fillStyle = lit ? (rand() < 0.7 ? "#ffd98a" : "#bfe3ff") : "#1c2333";
      winCtx.fillRect(4 + fx * 15, 6 + fy * 15, 10, 9);
    }
  }
  const winTex = new THREE.CanvasTexture(winCanvas);
  winTex.colorSpace = THREE.SRGBColorSpace;
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x111625,
    emissive: 0xffffff,
    emissiveMap: winTex,
    emissiveIntensity: 1.4,
    roughness: 0.8,
  });
  const beacons: THREE.Mesh[] = [];
  function tower(x: number, z: number, w: number, d: number, h: number, tag: string): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bodyM = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: 0x8b93a1, roughness: 0.85 }),
    );
    bodyM.position.y = h / 2;
    bodyM.castShadow = true;
    g.add(bodyM);
    const mkWin = (pw: number, px: number, pz: number, ry: number): void => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, h - 1.6), winMat);
      p.position.set(px, h / 2 + 0.4, pz);
      p.rotation.y = ry;
      g.add(p);
    };
    mkWin(w - 0.6, 0, -d / 2 - 0.02, Math.PI);
    mkWin(w - 0.6, 0, d / 2 + 0.02, 0);
    mkWin(d - 0.6, -w / 2 - 0.02, 0, -Math.PI / 2);
    mkWin(d - 0.6, w / 2 + 0.02, 0, Math.PI / 2);
    // lobi + kanopi
    const lobby = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffe6b3, emissiveIntensity: 1.0 }),
    );
    lobby.position.set(0, 0.9, -d / 2 - 0.02);
    lobby.rotation.y = Math.PI;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 1.0), darkMat);
    canopy.position.set(0, 1.95, -d / 2 - 0.5);
    g.add(lobby, canopy);
    // atap + antena + suar merah
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3), darkMat);
    roof.position.y = h + 0.15;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.0, 8), poleMat);
    ant.position.y = h + 1.7;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xef4444, emissiveIntensity: 2.0 }),
    );
    beacon.position.y = h + 3.2;
    g.add(roof, ant, beacon);
    beacons.push(beacon);
    const lb = makeLabel(tag, { scale: 0.0032 });
    lb.position.set(0, h + 0.9, 0);
    g.add(lb);
    group.add(g);
    box(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  }
  tower(-13, 53, 7, 7, 14, "GEDUNG A");
  tower(-2, 55, 8, 8, 18, "GEDUNG B");
  tower(17, 54, 7, 7, 12, "GEDUNG C");

  // ------------------------------------------------- kaki lima
  const cartLampSprites: THREE.Sprite[] = [];
  function cart(x: number, z: number, rotY: number, name: string, canopyCol: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const bodyM = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.75), woodMat);
    bodyM.position.y = 0.65;
    bodyM.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.85), new THREE.MeshStandardMaterial({ color: 0xd6a45c, roughness: 0.8 }));
    top.position.y = 1.05;
    g.add(bodyM, top);
    for (const wx of [-0.45, 0.45]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 14), darkMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.28, 0.42);
      g.add(wheel);
    }
    // dagangan
    const goodsCols = [0xfbbf24, 0x86efac, 0xfca5a5];
    for (let i = 0; i < 3; i++) {
      const gd = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.14, 0.4),
        new THREE.MeshStandardMaterial({ color: goodsCols[i], roughness: 0.8 }),
      );
      gd.position.set(-0.4 + i * 0.4, 1.15, 0);
      g.add(gd);
    }
    // payung
    const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 8), woodMat);
    umbPole.position.set(0, 1.9, 0.25);
    const umb = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: canopyCol, roughness: 0.8 }),
    );
    umb.position.set(0, 2.85, 0.25);
    umb.castShadow = true;
    g.add(umbPole, umb);
    // lampu gantung (menyala malam hari)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe6b3 }),
    );
    bulb.position.set(0.5, 2.1, -0.3);
    const halo = glow(0xffe6b3, 1.0);
    halo.position.copy(bulb.position);
    halo.visible = true;
    g.add(bulb, halo);
    cartLampSprites.push(halo);
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 10), woodMat);
    stool.position.set(-1.1, 0.2, -0.5);
    g.add(stool);
    const lb = makeLabel(name, { scale: 0.0024 });
    lb.position.set(0, 3.4, 0);
    g.add(lb);
    shadowed(g);
    group.add(g);
    box(x - 0.8, x + 0.8, z - 0.6, z + 0.6);
  }
  cart(-2.5, 31.8, 0, "Sate Madura", 0xdc2626);
  cart(3.5, 31.8, 0, "Gorengan", 0x2563eb);
  cart(14.5, 48.6, Math.PI, "Bakso", 0x16a34a);

  // ------------------------------------------------- lampu jalan
  const dHeadMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const dPoolMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0.16, depthWrite: false });
  const dHalos: THREE.Sprite[] = [];
  const dPools: THREE.Mesh[] = [];
  for (const [lx, lz] of [[7, 39.2], [13, 39.2], [7, 46.8], [13, 46.8], [-10, 47], [18, 39]] as Array<[number, number]>) {
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 8), poleMat);
    lp.position.set(lx, 2.2, lz);
    lp.castShadow = true;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.0), poleMat);
    armL.position.set(lx, 4.35, lz + (lz < 43 ? 0.45 : -0.45));
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.22), dHeadMat);
    head.position.set(lx, 4.3, lz + (lz < 43 ? 0.9 : -0.9));
    const halo = glow(0xffe6b3, 1.3);
    halo.position.set(lx, 4.2, lz + (lz < 43 ? 0.9 : -0.9));
    halo.visible = true;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), dPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx, 0.025, lz + (lz < 43 ? 0.9 : -0.9));
    group.add(lp, armL, head, halo, pool);
    dHalos.push(halo);
    dPools.push(pool);
    box(lx - 0.2, lx + 0.2, lz - 0.2, lz + 0.2);
  }

  // ------------------------------------------------- pohon
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.9 });
  const leafCols = [0x166534, 0x15803d, 0x14532d];
  const treeSpots: Array<[number, number]> = [
    [-17.5, 34], [-17.5, 44], [-17.5, 56], [0, 59],
    [6.5, 59], [19.5, 34], [19.5, 60], [15, 31.5],
  ];
  for (const [tx, tz] of treeSpots) {
    const jx = tx + (rand() - 0.5) * 0.5;
    const jz = tz + (rand() - 0.5) * 0.5;
    box(jx - 0.3, jx + 0.3, jz - 0.3, jz + 0.3);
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

  // ------------------------------------------------- taman kota
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 1 });
  function hedge(x0: number, x1: number, z0: number, z1: number): void {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), hedgeMat);
    h.position.set((x0 + x1) / 2, 0.27, (z0 + z1) / 2);
    h.castShadow = true;
    group.add(h);
    box(x0, x1, z0, z1);
  }
  hedge(13, 20, 30.85, 31.15); // utara
  hedge(13, 15, 38.45, 38.75); // selatan kiri (celah x 15..17)
  hedge(17, 20, 38.45, 38.75); // selatan kanan
  hedge(12.85, 13.15, 31, 34); // barat atas (celah masuk z 34..36)
  hedge(12.85, 13.15, 36, 38.6); // barat bawah
  hedge(19.85, 20.15, 31, 38.6); // timur
  const parkGrass = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 7.4),
    new THREE.MeshStandardMaterial({ color: 0x1f5c2e, roughness: 1 }),
  );
  parkGrass.rotation.x = -Math.PI / 2;
  parkGrass.position.set(16.5, 0.0, 34.9);
  parkGrass.receiveShadow = true;
  group.add(parkGrass);
  // perosotan
  const slideMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.6), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 }));
  plat.position.set(14.2, 0.45, 33);
  plat.castShadow = true;
  group.add(plat);
  for (const rx of [13.95, 14.45]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), poleMat);
    rail.position.set(rx, 0.55, 32.55);
    group.add(rail);
  }
  for (let i = 0; i < 3; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), poleMat);
    rung.position.set(14.2, 0.25 + i * 0.3, 32.55);
    group.add(rung);
  }
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 2.2), slideMat);
  chute.position.set(14.2, 0.55, 34.2);
  chute.rotation.x = 0.42;
  chute.castShadow = true;
  group.add(chute);
  box(13.7, 14.7, 32.3, 34.0);
  // ayunan (2 dudukan bergoyang)
  const swingPivots: THREE.Group[] = [];
  for (const lx of [17.2, 18.8]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8), poleMat);
    leg.position.set(lx, 1.1, 33);
    leg.castShadow = true;
    group.add(leg);
  }
  const swingBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.08), poleMat);
  swingBar.position.set(18, 2.2, 33);
  group.add(swingBar);
  for (const sx of [17.6, 18.4]) {
    const piv = new THREE.Group();
    piv.position.set(sx, 2.16, 33);
    for (const cx of [-0.18, 0.18]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6), darkMat);
      chain.position.set(cx, -0.6, 0);
      piv.add(chain);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.3), woodMat);
    seat.position.set(0, -1.2, 0);
    piv.add(seat);
    group.add(piv);
    swingPivots.push(piv);
  }
  box(17.0, 19.0, 32.6, 33.6);
  // bangku taman
  function parkBench(bx: number, bz: number): void {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.45), woodMat);
    seat.position.set(bx, 0.45, bz);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.07), woodMat);
    back.position.set(bx, 0.7, bz + 0.22);
    group.add(seat, back);
    for (const lx of [bx - 0.5, bx + 0.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.4), darkMat);
      leg.position.set(lx, 0.22, bz);
      group.add(leg);
    }
    box(bx - 0.65, bx + 0.65, bz - 0.3, bz + 0.3);
  }
  parkBench(14, 37.5);
  parkBench(19, 37.5);
  // kotak bunga
  const flowerCols = [0xef4444, 0xfbbf24, 0xf472b6, 0xf8fafc, 0xfb923c];
  for (const [fx, fz] of [[13.6, 31.6], [19.4, 37.9]] as Array<[number, number]>) {
    const fbox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.45), woodMat);
    fbox.position.set(fx, 0.15, fz);
    group.add(fbox);
    for (let i = 0; i < 5; i++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshStandardMaterial({ color: flowerCols[i], roughness: 0.7 }),
      );
      fl.position.set(fx - 0.32 + i * 0.16, 0.38, fz);
      group.add(fl);
    }
    box(fx - 0.5, fx + 0.5, fz - 0.28, fz + 0.28);
  }
  // lampu taman (ikut siang/malam)
  const plPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.5, 8), poleMat);
  plPole.position.set(13.8, 1.75, 36.5);
  plPole.castShadow = true;
  const plHead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), dHeadMat);
  plHead.position.set(13.8, 3.55, 36.5);
  const plHalo = glow(0xffe6b3, 1.3);
  plHalo.position.set(13.8, 3.5, 36.5);
  plHalo.visible = true;
  const plPool = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), dPoolMat);
  plPool.rotation.x = -Math.PI / 2;
  plPool.position.set(13.8, 0.025, 36.5);
  group.add(plPole, plHead, plHalo, plPool);
  dHalos.push(plHalo);
  dPools.push(plPool);
  box(13.6, 14.0, 36.3, 36.7);
  // bola bermain
  const parkBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }),
  );
  parkBall.position.set(18.3, 0.16, 35.3);
  parkBall.castShadow = true;
  group.add(parkBall);
  const parkLb = makeLabel("TAMAN KOTA", { scale: 0.003 });
  parkLb.position.set(16.5, 4.2, 35);
  group.add(parkLb);

  // ------------------------------------------------- NPC distrik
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
    yard: Array<[number, number]>;
    yardIdx: number;
  }
  const npcs: Npc[] = [];
  function spawnNpc(sx: number, sz: number, yard: Array<[number, number]>, defIdx: number, kid = false): void {
    const def = DISTRICT_NPCS[defIdx % DISTRICT_NPCS.length];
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
    const bodyM = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.55, 4, 10), shirtMat);
    bodyM.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skinMat);
    head.position.y = 1.56;
    g.add(pants, bodyM, head);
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
    const s = kid ? 0.6 : 0.92 + rand() * 0.16;
    g.scale.setScalar(s);
    g.position.set(sx, 0, sz);
    group.add(g);
    npcs.push({ g, armL, armR, tx: sx, tz: sz, speed: kid ? 2.2 + rand() * 0.6 : 0.8 + rand() * 0.6, wait: rand() * 2, phase: rand() * 6.28, yard, yardIdx: 0 });
  }
  spawnNpc(-16, 39.2, [[-16, 39.2], [-2, 39.2], [6, 39.2]], 0);
  spawnNpc(18, 47.2, [[18, 47.2], [4, 47.2], [-6, 47.2]], 1);
  // anak-anak bermain kejar-kejaran di taman kota + Bu Wati menjaga
  spawnNpc(15.0, 33.8, [[15.0, 33.8], [18.3, 33.8], [18.3, 36.8], [15.0, 36.8]], 2, true);
  spawnNpc(18.3, 36.8, [[18.3, 36.8], [15.0, 36.8], [15.0, 33.8], [18.3, 33.8]], 3, true);
  spawnNpc(18.3, 33.8, [[18.3, 33.8], [18.3, 36.8], [15.0, 36.8], [15.0, 33.8]], 4, true);
  spawnNpc(16.5, 37.8, [[16.5, 37.8]], 5);
  function getNpcs(): NpcInfo[] {
    return npcs.map((n, i) => ({ def: DISTRICT_NPCS[i % DISTRICT_NPCS.length], pos: n.g.position }));
  }

  // ------------------------------------------------- mobil jalan raya
  interface Car {
    g: THREE.Group;
    wheels: THREE.Group[];
    dir: 1 | -1;
    speed: number;
  }
  const cars: Car[] = [];
  const dCarBeams: THREE.Sprite[] = [];
  function spawnCar(color: number, laneZ: number, dir: 1 | -1, speed: number, startX: number): void {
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
    dCarBeams.push(beam);
    if (dir === -1) g.rotation.y = Math.PI;
    g.position.set(startX, 0, laneZ);
    group.add(g);
    cars.push({ g, wheels, dir, speed });
  }
  spawnCar(0x16a34a, 41.8, 1, 7.5, -19);
  spawnCar(0xf59e0b, 44.2, -1, 8.5, 19);

  // ------------------------------------------------- hujan
  const RAIN_N = 1200;
  const rainPos = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < RAIN_N; i++) {
    rainPos[i * 3] = (rand() - 0.5) * 30;
    rainPos[i * 3 + 1] = rand() * 18;
    rainPos[i * 3 + 2] = (rand() - 0.5) * 30;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0x9ecbff,
    size: 0.09,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.visible = false;
  rain.frustumCulled = false;
  group.add(rain);
  let rainOn = false;

  // ------------------------------------------------- matahari / bulan
  const sun = new THREE.DirectionalLight(0x8fb4ff, 0.4);
  sun.position.set(-14, 26, 8);
  const hemi = new THREE.HemisphereLight(0x223052, 0x0a0f0a, 0.45);
  group.add(sun, hemi);
  let night = true;
  function setNight(on: boolean): void {
    night = on;
    if (on) {
      sun.color.set(0x8fb4ff);
      sun.intensity = 0.4;
      sun.position.set(-14, 26, 8);
      hemi.color.set(0x223052);
      hemi.groundColor.set(0x0a0f0a);
      hemi.intensity = 0.45;
      winMat.emissiveIntensity = 1.4;
    } else {
      sun.color.set(0xfff2dd);
      sun.intensity = 2.0;
      sun.position.set(18, 30, 20);
      hemi.color.set(0xbfd9ff);
      hemi.groundColor.set(0x43503f);
      hemi.intensity = 0.85;
      winMat.emissiveIntensity = 0.12;
    }
    dHeadMat.color.set(on ? 0xfef3c7 : 0x8a8f98);
    for (const h of dHalos) h.visible = on;
    for (const p of dPools) p.visible = on;
    for (const b of dCarBeams) b.visible = on;
    for (const s of cartLampSprites) s.visible = on;
  }
  function setRain(on: boolean): void {
    rainOn = on;
    rain.visible = on;
  }
  function cycleTv(): number {
    tvChannel = (tvChannel + 1) % tvNames.length;
    drawTv();
    tvTex.needsUpdate = true;
    return tvChannel;
  }

  // ------------------------------------------------- stasiun
  const mkStation = (
    id: StationId,
    x: number,
    z: number,
    r: number,
    cam: [number, number, number],
    look: [number, number, number],
  ): StationDef => ({
    id,
    stepNo: 0,
    pos: new THREE.Vector3(x, 0, z),
    r,
    camPos: new THREE.Vector3(...cam),
    camLook: new THREE.Vector3(...look),
  });
  const stations: StationDef[] = [
    mkStation("sofa", -13.9, 35.5, 1.6, [-15.5, 1.6, 35.5], [-12, 1.1, 35.5]),
    mkStation("tv", -12.9, 35.5, 1.2, [-14.2, 1.6, 35.5], [-12.3, 1.0, 35.5]),
    mkStation("pingpong", -10, 34.2, 1.5, [-10, 2.0, 32.8], [-10, 0.8, 36]),
    mkStation("dingdong", -10, 37.4, 1.4, [-10, 1.7, 36.2], [-10, 1.1, 38.4]),
    mkStation("gym", -6, 33.6, 1.6, [-6, 2.1, 33.6], [-6, 0.8, 37]),
    mkStation("stall", -2.5, 30.9, 1.3, [-2.5, 1.8, 29.6], [-2.5, 1.2, 31.8]),
    mkStation("stall", 3.5, 30.9, 1.3, [3.5, 1.8, 29.6], [3.5, 1.2, 31.8]),
    mkStation("stall", 14.5, 47.5, 1.3, [14.5, 1.8, 46.2], [14.5, 1.2, 48.6]),
  ];

  return {
    group,
    stations,
    colliders,
    setNight,
    setRain,
    cycleTv,
    tvNames,
    getNpcs,
    updateAmbient: (t: number, dt: number, px: number, pz: number) => {
      const step = Math.min(dt, 0.05);
      // lampu lalu lintas: hijau 5 dtk, kuning 1,5 dtk, merah 5 dtk
      const phase = t % 11.5;
      const active = phase < 5 ? 2 : phase < 6.5 ? 1 : 0;
      for (let i = 0; i < 3; i++) {
        (tlLamps[i].material as THREE.MeshStandardMaterial).emissiveIntensity = i === active ? 2.2 : 0.15;
      }
      // kedip suar gedung + flicker TV
      const blink = Math.sin(t * 4) > 0 ? 2.4 : 0.4;
      for (const b of beacons) {
        (b.material as THREE.MeshStandardMaterial).emissiveIntensity = night ? blink : 0.4;
      }
      tvScreenMat.emissiveIntensity = 1.25 + Math.sin(t * 13) * 0.08;
      // hujan mengikuti pemain
      if (rainOn) {
        rain.position.set(px, 0, pz);
        const arr = (rainGeo.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
        for (let i = 0; i < RAIN_N; i++) {
          arr[i * 3 + 1] -= 20 * step;
          if (arr[i * 3 + 1] < 0) {
            arr[i * 3 + 1] = 18;
            arr[i * 3] = (rand() - 0.5) * 30;
            arr[i * 3 + 2] = (rand() - 0.5) * 30;
          }
        }
        rainGeo.getAttribute("position").needsUpdate = true;
      }
      // NPC trotoar
      for (const n of npcs) {
        if (n.wait > 0) {
          n.wait -= step;
          if (n.wait <= 0) {
            n.yardIdx = (n.yardIdx + 1) % n.yard.length;
            const wp = n.yard[n.yardIdx];
            n.tx = wp[0];
            n.tz = wp[1];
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
        n.g.position.x += (dx / d) * n.speed * step;
        n.g.position.z += (dz / d) * n.speed * step;
        n.g.rotation.y = Math.atan2(dx, dz);
        n.g.position.y = Math.abs(Math.sin(t * 7 * n.speed + n.phase)) * 0.045;
      }
      for (const n of npcs) {
        const sw = Math.sin(t * 7 * n.speed + n.phase) * (n.wait > 0 ? 0.12 : 0.55);
        n.armL.rotation.x = sw;
        n.armR.rotation.x = -sw;
      }
      // ayunan bergoyang + bola menggelinding di taman kota
      for (let i = 0; i < swingPivots.length; i++) {
        swingPivots[i].rotation.x = Math.sin(t * 2.2 + i * 1.7) * 0.45;
      }
      const ba = t * 1.1;
      parkBall.position.set(16.6 + Math.cos(ba) * 1.7, 0.16, 35.3 + Math.sin(ba) * 1.4);
      parkBall.rotation.x += step * 3;
      parkBall.rotation.z += step * 1.2;
      // mobil jalan raya
      for (const c of cars) {
        c.g.position.x += c.dir * c.speed * step;
        if (c.g.position.x > 21.5) c.g.position.x = -21.5;
        else if (c.g.position.x < -21.5) c.g.position.x = 21.5;
        for (const w of c.wheels) w.rotation.z -= (c.speed * step) / 0.3;
      }
    },
  };
}
