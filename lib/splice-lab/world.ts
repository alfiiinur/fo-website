// Ruangan Lab Splicing: meja kerja, alat, rak kabel, ODP, dan animasi tiap tahap.
import * as THREE from "three";
import type { StationId, ToolId } from "@/lib/fiber-data";
import { disposeObject, makeFloorMarker, makeLabel, shadowed } from "@/lib/three-utils";

export interface StationDef {
  id: StationId;
  stepNo: number; // 1..8
  pos: THREE.Vector3; // titik interaksi (lantai)
  r: number;
  camPos: THREE.Vector3; // kamera makro saat kerja
  camLook: THREE.Vector3;
  /** Penanda khusus, mis. "indoor" untuk stasiun di dalam rumah warga. */
  tag?: string;
}

export interface WorldRefs {
  group: THREE.Group;
  stations: StationDef[];
  colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  setToolVisible: (tool: ToolId, vis: boolean) => void;
  setStationState: (stepIdx: number, done: boolean[]) => void;
  setWork: (station: StationId | null, p: number) => void;
  setComplete: (on: boolean) => void;
  buildHeldProp: (tool: ToolId) => THREE.Group;
  updateTarget: (pos: THREE.Vector3 | null, t: number) => void;
  updateAmbient: (t: number, dt: number) => void;
  setLabelsVisible: (vis: boolean) => void;
  /** Tembakkan pulsa cahaya di jalur ODP (tray → splitter → adapter → ONT). */
  pulseFire: (colorHex: number) => void;
  /** Sorot VFL merah di alur splicer (visual saja, dimatikan manual). */
  setSplicerVfl: (on: boolean) => void;
  /** Ganti channel TV ruang sofa lab, mengembalikan indeks channel. */
  cycleTvLab: () => number;
  tvLabNames: string[];
  /** Gambar ulang sticky note di papan office. */
  refreshStickyBoard: (notes: Array<{ text: string; color: string }>) => void;
}

const BENCH_Y = 0.92; // permukaan meja
const BENCH_Z = -2.85;

export function buildLab(): WorldRefs {
  const group = new THREE.Group();

  // ------------------------------------------------------------------ cahaya
  group.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -7;
  key.shadow.camera.right = 7;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -7;
  key.shadow.camera.far = 25;
  key.shadow.bias = -0.0004;
  group.add(key);
  const benchLight = new THREE.PointLight(0xffe6b3, 18, 9, 1.8);
  benchLight.position.set(0, 2.6, -2.2);
  group.add(benchLight);
  const fillLight = new THREE.PointLight(0x93c5fd, 8, 12, 1.8);
  fillLight.position.set(0, 2.8, 3.2);
  group.add(fillLight);

  // ------------------------------------------------------------------ lantai
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 10),
    new THREE.MeshStandardMaterial({ color: 0x182234, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.3);
  floor.receiveShadow = true;
  group.add(floor);
  const grid = new THREE.GridHelper(12, 24, 0x2b4a6f, 0x22354e);
  grid.position.set(0, 0.01, 0.3);
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.4;
  group.add(grid);
  // garis aman kuning depan meja
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
  for (const x of [-2.5, 2.5]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 2.4), lineMat);
    post.position.set(x, 0.012, -1.0);
    group.add(post);
  }
  const front = new THREE.Mesh(new THREE.BoxGeometry(5.06, 0.02, 0.06), lineMat);
  front.position.set(0, 0.012, 0.2);
  group.add(front);

  // ------------------------------------------------------------------ dinding
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x243447, roughness: 0.9 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(11, 3.4, 0.2), wallMat);
  backWall.position.set(0, 1.7, -3.65);
  backWall.receiveShadow = true;
  // dinding barat dengan lubang pintu ke aneks ruang santai (z -0.2..1.4)
  const wallL1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 4.5), wallMat);
  wallL1.position.set(-5.2, 1.7, -2.45);
  const wallL2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 3.9), wallMat);
  wallL2.position.set(-5.2, 1.7, 3.35);
  wallL1.receiveShadow = true;
  wallL2.receiveShadow = true;
  // dinding timur dengan lubang pintu ke ruang server (z 0.4..2.0)
  const wallR1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 5.2), wallMat);
  wallR1.position.set(5.2, 1.7, -2.1);
  const wallR2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 3.4), wallMat);
  wallR2.position.set(5.2, 1.7, 3.6);
  wallR1.receiveShadow = true;
  wallR2.receiveShadow = true;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });
  for (const fz of [0.4, 2.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.4, 0.12), frameMat);
    post.position.set(5.2, 1.2, fz);
    group.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.72), frameMat);
  lintel.position.set(5.2, 2.45, 1.2);
  group.add(lintel);
  const srvDoorLabel = makeLabel("Ruang Server →", { scale: 0.0024 });
  srvDoorLabel.position.set(4.6, 2.2, 1.2);
  group.add(srvDoorLabel);
  // kusen pintu barat ke aneks
  for (const fz of [-0.2, 1.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.4, 0.12), frameMat);
    post.position.set(-5.2, 1.2, fz);
    group.add(post);
  }
  const lintelW = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.72), frameMat);
  lintelW.position.set(-5.2, 2.45, 0.6);
  group.add(lintelW);
  const chillDoorLabel = makeLabel("← Ruang Santai", { scale: 0.0024 });
  chillDoorLabel.position.set(-4.6, 2.2, 0.6);
  group.add(chillDoorLabel);
  group.add(backWall, wallL1, wallL2, wallR1, wallR2);

  // ------------------------------------------------------------------ atap lab
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4a63, roughness: 0.9 });
  const labRoof = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.25, 8.4), roofMat);
  labRoof.position.set(0, 3.52, 0.3);
  labRoof.castShadow = true;
  labRoof.receiveShadow = true;
  group.add(labRoof);
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
  for (const bz of [-2.2, 0.3, 2.8]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.12, 0.16), beamMat);
    beam.position.set(0, 3.34, bz);
    group.add(beam);
  }
  const labSign = makeLabel("LAB SPLICING", { scale: 0.004 });
  labSign.position.set(0, 4.05, 4.2);
  group.add(labSign);

  // ------------------------------------------------- dinding kaca depan (selatan)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fd8ff,
    transparent: true,
    opacity: 0.25,
    roughness: 0.08,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.4 });
  for (const gx of [-3.0, 3.0]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 0.08), glassMat);
    panel.position.set(gx, 1.3, 4.2);
    group.add(panel);
    // tiang-tiang vertikal bingkai
    for (const px of [gx - 2.2, gx, gx + 2.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.6, 0.12), glassFrameMat);
      post.position.set(px, 1.3, 4.2);
      group.add(post);
    }
  }
  // kusen atas + ambang pintu kaca (celah x -0.8..0.8)
  const glassHeader = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 0.1), glassMat);
  glassHeader.position.set(0, 3.0, 4.2);
  group.add(glassHeader);
  const glassRail = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.1, 0.14), glassFrameMat);
  glassRail.position.set(0, 2.65, 4.2);
  group.add(glassRail);
  for (const px of [-0.85, 0.85]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.14), glassFrameMat);
    post.position.set(px, 1.3, 4.2);
    group.add(post);
  }
  // daun pintu geser (terbuka, menempel di panel samping)
  for (const px of [-1.25, 1.25]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.05), glassMat);
    leaf.position.set(px, 1.2, 4.32);
    group.add(leaf);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.06), glassFrameMat);
    handle.position.set(px + (px < 0 ? 0.32 : -0.32), 1.2, 4.32);
    group.add(handle);
  }
  const guide = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.03, 0.3), glassFrameMat);
  guide.position.set(0, 0.015, 4.2);
  group.add(guide);
  const sterileLabel = makeLabel("AREA STERIL — DILARANG MASUK SELAIN TEKNISI", { scale: 0.002 });
  sterileLabel.position.set(0, 2.25, 4.05);
  group.add(sterileLabel);

  // ------------------------------------------------------------------ aneks
  // Blok barat (x -11.4..-5.2): ruang chill, ruang sofa+TV, ruang office.
  const anxDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const anxTop = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
  const anxLeg = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
  const anxFloor = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.06, 9.0),
    new THREE.MeshStandardMaterial({ color: 0x2b3448, roughness: 0.9 }),
  );
  anxFloor.position.set(-8.3, 0.0, 0.9);
  anxFloor.receiveShadow = true;
  group.add(anxFloor);
  const anxWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  function anxWall(w: number, h: number, d: number, x: number, y: number, z: number): void {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), anxWallMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  anxWall(0.2, 3.2, 9.0, -11.4, 1.6, 0.9); // barat
  anxWall(6.4, 3.2, 0.2, -8.3, 1.6, -3.6); // utara
  anxWall(6.4, 3.2, 0.2, -8.3, 1.6, 5.4); // selatan
  anxWall(0.2, 3.2, 1.4, -5.2, 1.6, 4.8); // timur (sambungan perluasan office)
  // sekat antar ruang (celah pintu x -8.9..-7.7)
  for (const pz of [-1.0, 1.6]) {
    anxWall(2.0, 3.0, 0.15, -10.4, 1.5, pz);
    anxWall(1.9, 3.0, 0.15, -6.15, 1.5, pz);
    for (const px of [-9.4, -7.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.2), frameMat);
      post.position.set(px, 1.2, pz);
      group.add(post);
    }
    const lin = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.12, 0.2), frameMat);
    lin.position.set(-8.25, 2.46, pz);
    group.add(lin);
  }
  const anxRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.22, 8.2), roofMat);
  anxRoof.position.set(-8.3, 3.3, 0.3);
  anxRoof.castShadow = true;
  anxRoof.receiveShadow = true;
  group.add(anxRoof);
  for (const [rx, rz, tag] of [[-8.3, -2.3, "RUANG CHILL"], [-8.3, 0.3, "RUANG SOFA & TV"], [-8.3, 2.9, "RUANG OFFICE"]] as Array<[number, number, string]>) {
    const lb = makeLabel(tag, { scale: 0.0026 });
    lb.position.set(rx, 2.75, rz);
    group.add(lb);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.06, 0.6),
      new THREE.MeshBasicMaterial({ color: 0xfff6e0 }),
    );
    panel.position.set(rx, 3.12, rz);
    group.add(panel);
    const pl = new THREE.PointLight(0xfff1d6, 5, 7, 1.8);
    pl.position.set(rx, 2.85, rz);
    group.add(pl);
  }
  const anxWood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });

  // ------------------------------------------------- ruang chill (beanbag)
  const chillRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 1 }),
  );
  chillRug.rotation.x = -Math.PI / 2;
  chillRug.position.set(-8.3, 0.045, -2.3);
  group.add(chillRug);
  function beanbag(x: number, z: number, color: number): void {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
    );
    b.scale.y = 0.62;
    b.position.set(x, 0.27, z);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }
  beanbag(-9.3, -2.6, 0xea580c);
  beanbag(-7.4, -2.0, 0x0d9488);
  const lowTable = new THREE.Group();
  lowTable.position.set(-8.3, 0, -2.95);
  const ltTop = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 16), anxWood);
  ltTop.position.y = 0.35;
  ltTop.castShadow = true;
  const ltLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.33, 10), anxWood);
  ltLeg.position.y = 0.17;
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.045, 0.1, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
  );
  mug.position.set(0.12, 0.43, 0.05);
  lowTable.add(ltTop, ltLeg, mug);
  group.add(lowTable);
  // lampu lantai + tanaman + poster
  const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.5, 8), anxDark);
  flPole.position.set(-10.8, 0.75, -1.5);
  const flShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.25, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7, side: THREE.DoubleSide }),
  );
  flShade.position.set(-10.8, 1.55, -1.5);
  const flBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe6b3 }),
  );
  flBulb.position.set(-10.8, 1.48, -1.5);
  group.add(flPole, flShade, flBulb);
  function anxPlant(x: number, z: number): void {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.25, 10),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 }),
    );
    pot.position.set(x, 0.15, z);
    pot.castShadow = true;
    const leafM = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 1 }),
    );
    leafM.position.set(x, 0.5, z);
    leafM.castShadow = true;
    group.add(pot, leafM);
  }
  anxPlant(-5.8, -3.0);
  const chillPoster = makeLabel("☕ Rehat sejenak, splice lanjut lagi…", { scale: 0.0022 });
  chillPoster.position.set(-8.3, 2.0, -3.45);
  group.add(chillPoster);

  // ------------------------------------------------- ruang sofa + TV lab
  // Sofa di sisi utara menghadap TV di dinding selatan; lorong timur bebas.
  const labSofaMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.9 });
  const labSofaCush = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.9 });
  const labSofaG = new THREE.Group();
  labSofaG.position.set(-10.0, 0, -0.45);
  const lsBase = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.35, 0.9), labSofaMat);
  lsBase.position.y = 0.25;
  const lsBack = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75, 0.22), labSofaMat);
  lsBack.position.set(0, 0.55, -0.34);
  labSofaG.add(lsBase, lsBack);
  for (const ax of [-0.89, 0.89]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.9), labSofaMat);
    arm.position.set(ax, 0.55, 0);
    labSofaG.add(arm);
  }
  for (const cx of [-0.45, 0.45]) {
    const cu = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.62), labSofaCush);
    cu.position.set(cx, 0.48, 0.05);
    labSofaG.add(cu);
  }
  shadowed(labSofaG);
  group.add(labSofaG);
  const labCoffee = new THREE.Group();
  labCoffee.position.set(-10.0, 0, 0.45);
  const lcTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.55), anxWood);
  lcTop.position.y = 0.4;
  lcTop.castShadow = true;
  labCoffee.add(lcTop);
  for (const [lx, lz] of [[-0.48, -0.22], [0.48, -0.22], [-0.48, 0.22], [0.48, 0.22]] as Array<[number, number]>) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.37, 0.06), anxWood);
    leg.position.set(lx, 0.185, lz);
    labCoffee.add(leg);
  }
  group.add(labCoffee);
  const labRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 24),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 1 }),
  );
  labRug.rotation.x = -Math.PI / 2;
  labRug.position.set(-10.0, 0.045, 0.45);
  group.add(labRug);
  anxPlant(-7.0, -0.5);
  // TV lab
  const tvLabNames = ["CH1 Berita Pagi", "CH2 Film Keluarga", "CH3 Musik Santai"];
  const tvLabCanvas = document.createElement("canvas");
  tvLabCanvas.width = 256;
  tvLabCanvas.height = 160;
  const tvLabCtx = tvLabCanvas.getContext("2d");
  if (!tvLabCtx) throw new Error("Canvas 2D tidak tersedia");
  let tvLabChannel = 0;
  const tvLabBg = ["#0ea5e9", "#b45309", "#9333ea"];
  function drawTvLab(): void {
    if (!tvLabCtx) return;
    tvLabCtx.fillStyle = tvLabBg[tvLabChannel];
    tvLabCtx.fillRect(0, 0, 256, 160);
    tvLabCtx.fillStyle = "rgba(255,255,255,0.88)";
    tvLabCtx.fillRect(20, 24, 216, 84);
    tvLabCtx.fillStyle = "#0f172a";
    tvLabCtx.font = "bold 22px sans-serif";
    tvLabCtx.textAlign = "center";
    tvLabCtx.fillText("LAB TV", 128, 58);
    tvLabCtx.font = "bold 16px sans-serif";
    tvLabCtx.fillText(tvLabNames[tvLabChannel], 128, 88);
    tvLabCtx.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < 160; y += 4) tvLabCtx.fillRect(0, y, 256, 1);
  }
  drawTvLab();
  const tvLabTex = new THREE.CanvasTexture(tvLabCanvas);
  tvLabTex.colorSpace = THREE.SRGBColorSpace;
  const labConsole = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.5), anxWood);
  labConsole.position.set(-10.5, 0.225, 1.25);
  labConsole.castShadow = true;
  const labTvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.08), anxDark);
  labTvFrame.position.set(-10.5, 0.95, 1.42);
  labTvFrame.castShadow = true;
  const tvLabScreenMat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: 0xffffff,
    emissiveMap: tvLabTex,
    emissiveIntensity: 1.3,
    roughness: 0.4,
  });
  const labTvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.88), tvLabScreenMat);
  labTvScreen.rotation.y = Math.PI;
  labTvScreen.position.set(-10.5, 0.95, 1.37);
  group.add(labConsole, labTvFrame, labTvScreen);
  function cycleTvLab(): number {
    tvLabChannel = (tvLabChannel + 1) % tvLabNames.length;
    drawTvLab();
    tvLabTex.needsUpdate = true;
    return tvLabChannel;
  }

  // ------------------------------------------------- ruang office
  const offDeskTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.7), anxTop);
  offDeskTop.position.set(-8.3, 0.74, 2.7);
  offDeskTop.castShadow = true;
  group.add(offDeskTop);
  for (const [lx, lz] of [[-9.0, 2.4], [-7.6, 2.4], [-9.0, 3.0], [-7.6, 3.0]] as Array<[number, number]>) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.71, 0.06), anxLeg);
    leg.position.set(lx, 0.355, lz);
    group.add(leg);
  }
  const offMonStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), anxDark);
  offMonStand.position.set(-8.3, 0.85, 2.55);
  const offMonFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.05), anxDark);
  offMonFrame.position.set(-8.3, 1.12, 2.55);
  offMonFrame.castShadow = true;
  group.add(offMonStand, offMonFrame);
  const offCanvas = document.createElement("canvas");
  offCanvas.width = 256;
  offCanvas.height = 160;
  const offCtx = offCanvas.getContext("2d");
  if (!offCtx) throw new Error("Canvas 2D tidak tersedia");
  {
    const grad = offCtx.createLinearGradient(0, 0, 256, 160);
    grad.addColorStop(0, "#1e3a8a");
    grad.addColorStop(1, "#0ea5e9");
    offCtx.fillStyle = grad;
    offCtx.fillRect(0, 0, 256, 160);
    offCtx.fillStyle = "rgba(0,0,0,0.45)";
    offCtx.fillRect(0, 0, 256, 26);
    offCtx.fillStyle = "#f8fafc";
    offCtx.font = "bold 14px sans-serif";
    offCtx.textAlign = "left";
    offCtx.fillText("FiberOS — Office", 10, 18);
    offCtx.textAlign = "right";
    offCtx.fillText("08:00", 246, 18);
    const icons: Array<[number, string, string]> = [[30, "#22c55e", "Task"], [105, "#eab308", "Notes"], [180, "#38bdf8", "Web"]];
    for (const [ix, col, tag] of icons) {
      offCtx.fillStyle = col;
      offCtx.fillRect(ix, 60, 46, 40);
      offCtx.fillStyle = "#0f172a";
      offCtx.font = "bold 13px sans-serif";
      offCtx.textAlign = "center";
      offCtx.fillText(tag, ix + 23, 86);
    }
  }
  const offTex = new THREE.CanvasTexture(offCanvas);
  offTex.colorSpace = THREE.SRGBColorSpace;
  const offScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.34),
    new THREE.MeshBasicMaterial({ map: offTex }),
  );
  offScreen.position.set(-8.3, 1.12, 2.58);
  group.add(offScreen);
  const offKb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.16), anxDark);
  offKb.position.set(-8.3, 0.79, 2.87);
  group.add(offKb);
  const offTower = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.45, 0.4), anxDark);
  offTower.position.set(-7.35, 0.26, 2.65);
  offTower.castShadow = true;
  group.add(offTower);
  const offTowerLed = new THREE.Mesh(
    new THREE.PlaneGeometry(0.03, 0.03),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  offTowerLed.position.set(-7.35, 0.4, 2.86);
  group.add(offTowerLed);
  // kursi office (tanpa collider agar bisa diduduki)
  const offChairMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 });
  const offSeat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.45), offChairMat);
  offSeat.position.set(-8.3, 0.5, 3.35);
  const offBack = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.06), offChairMat);
  offBack.position.set(-8.3, 0.85, 3.6);
  const offPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), anxLeg);
  offPole.position.set(-8.3, 0.25, 3.35);
  group.add(offSeat, offBack, offPole);
  // rak buku + whiteboard + karpet + tanaman
  const offShelf = new THREE.Group();
  offShelf.position.set(-10.95, 0, 3.55);
  const shelfBody = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 1.2), anxWood);
  shelfBody.position.y = 0.9;
  shelfBody.castShadow = true;
  offShelf.add(shelfBody);
  const bookCols = [0xdc2626, 0x2563eb, 0x16a34a, 0xeab308, 0x9333ea, 0xf97316];
  for (let i = 0; i < 6; i++) {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.28, 0.12),
      new THREE.MeshStandardMaterial({ color: bookCols[i], roughness: 0.7 }),
    );
    book.position.set(0.02, 0.5 + Math.floor(i / 3) * 0.55, -0.3 + (i % 3) * 0.3);
    offShelf.add(book);
  }
  group.add(offShelf);
  const wbCanvas = document.createElement("canvas");
  wbCanvas.width = 256;
  wbCanvas.height = 160;
  const wbCtx = wbCanvas.getContext("2d");
  if (wbCtx) {
    wbCtx.fillStyle = "#f8fafc";
    wbCtx.fillRect(0, 0, 256, 160);
    wbCtx.fillStyle = "#dc2626";
    wbCtx.font = "bold 22px sans-serif";
    wbCtx.textAlign = "left";
    wbCtx.fillText("DAILY TASK", 14, 32);
    wbCtx.fillStyle = "#1e293b";
    wbCtx.font = "16px sans-serif";
    wbCtx.fillText("☑ Patroli ODP", 14, 62);
    wbCtx.fillText("☑ Ukur OPM", 14, 88);
    wbCtx.fillText("☐ Kunjungan Rumah C", 14, 114);
    wbCtx.fillText("☐ Update NOC", 14, 140);
  }
  const wbTex = new THREE.CanvasTexture(wbCanvas);
  wbTex.colorSpace = THREE.SRGBColorSpace;
  const wbFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 1.5), anxLeg);
  wbFrame.position.set(-5.26, 1.7, 2.9);
  const wbPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.9),
    new THREE.MeshBasicMaterial({ map: wbTex }),
  );
  wbPlane.rotation.y = -Math.PI / 2;
  wbPlane.position.set(-5.22, 1.7, 2.9);
  group.add(wbFrame, wbPlane);
  // papan sticky note (dinding selatan office)
  const stickyCanvas = document.createElement("canvas");
  stickyCanvas.width = 512;
  stickyCanvas.height = 288;
  const stickyCtxRaw = stickyCanvas.getContext("2d");
  if (!stickyCtxRaw) throw new Error("Canvas 2D tidak tersedia");
  const stickyCtx: CanvasRenderingContext2D = stickyCtxRaw;
  function drawStickyBoard(notes: Array<{ text: string; color: string }>): void {
    stickyCtx.fillStyle = "#9c6b3c";
    stickyCtx.fillRect(0, 0, 512, 288);
    stickyCtx.fillStyle = "#7c5427";
    stickyCtx.fillRect(0, 0, 512, 10);
    stickyCtx.fillRect(0, 278, 512, 10);
    const shown = notes.slice(0, 12);
    for (let i = 0; i < shown.length; i++) {
      const cx = 16 + (i % 4) * 122;
      const cy = 20 + Math.floor(i / 4) * 86;
      stickyCtx.save();
      stickyCtx.translate(cx + 54, cy + 34);
      stickyCtx.rotate((i % 2 === 0 ? -1 : 1) * 0.03);
      stickyCtx.fillStyle = shown[i].color;
      stickyCtx.fillRect(-54, -34, 108, 68);
      stickyCtx.fillStyle = "rgba(0,0,0,0.15)";
      stickyCtx.fillRect(-54, 24, 108, 10);
      stickyCtx.fillStyle = "#1f2937";
      stickyCtx.font = "13px system-ui";
      stickyCtx.textAlign = "center";
      const words = shown[i].text.split(" ");
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        const t = cur ? `${cur} ${w}` : w;
        if (stickyCtx.measureText(t).width > 92 && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = t;
        }
      }
      if (cur) lines.push(cur);
      for (let li = 0; li < Math.min(3, lines.length); li++) {
        stickyCtx.fillText(lines[li].slice(0, 16), 0, -8 + li * 17);
      }
      stickyCtx.fillStyle = "#374151";
      stickyCtx.beginPath();
      stickyCtx.arc(0, -28, 4, 0, Math.PI * 2);
      stickyCtx.fill();
      stickyCtx.restore();
    }
    stickyTex.needsUpdate = true;
  }
  const stickyTex = new THREE.CanvasTexture(stickyCanvas);
  stickyTex.colorSpace = THREE.SRGBColorSpace;
  const stickyFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 0.06), anxLeg);
  stickyFrame.position.set(-8.3, 1.7, 5.26);
  const stickyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.86, 1.06),
    new THREE.MeshBasicMaterial({ map: stickyTex }),
  );
  stickyPlane.rotation.y = Math.PI;
  stickyPlane.position.set(-8.3, 1.7, 5.22);
  group.add(stickyFrame, stickyPlane);
  const stickyLb = makeLabel("PAPAN IDE", { scale: 0.0024 });
  stickyLb.position.set(-8.3, 2.5, 5.2);
  group.add(stickyLb);
  drawStickyBoard([]);
  function refreshStickyBoard(notes: Array<{ text: string; color: string }>): void {
    drawStickyBoard(notes);
  }
  const offRug = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.02, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x134e4a, roughness: 1 }),
  );
  offRug.position.set(-8.3, 0.04, 2.9);
  group.add(offRug);
  anxPlant(-5.8, 3.7);

  // poster SOP di dinding belakang
  const poster = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 2.2),
    new THREE.MeshBasicMaterial({ map: drawPoster() }),
  );
  poster.position.set(-3.3, 1.75, -3.54);
  group.add(poster);
  // lampu strip dinding
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  for (const x of [-2.5, 0, 2.5]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.1), stripMat);
    strip.position.set(x, 3.05, -3.53);
    group.add(strip);
  }

  // ------------------------------------------------------------------ meja
  const bench = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.08, 1.05), topMat);
  top.position.set(0, BENCH_Y - 0.04, BENCH_Z);
  bench.add(top);
  for (const [lx, lz] of [[-2.25, -3.3], [2.25, -3.3], [-2.25, -2.4], [2.25, -2.4]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, BENCH_Y - 0.08, 0.09), legMat);
    leg.position.set(lx, (BENCH_Y - 0.08) / 2, lz);
    bench.add(leg);
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.05, 0.9), legMat);
  shelf.position.set(0, 0.35, BENCH_Z);
  bench.add(shelf);
  // alas kerja hijau
  const mat0 = new THREE.Mesh(
    new THREE.BoxGeometry(4.3, 0.015, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.9 }),
  );
  mat0.position.set(0, BENCH_Y + 0.008, BENCH_Z);
  bench.add(mat0);
  shadowed(bench);
  group.add(bench);

  // ---------------------------------------------------------------- alat bantu
  const steel = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.35, metalness: 0.8 });
  const darkPlastic = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const bluePlastic = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 });
  const bareGlass = new THREE.MeshStandardMaterial({
    color: 0xbfe9ff,
    roughness: 0.15,
    metalness: 0.1,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  const jacketBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 });
  const sleeveWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  function ledDot(): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 1.6 }),
    );
    return m;
  }
  function setLed(led: THREE.Mesh, mode: "todo" | "now" | "done") {
    const m = led.material as THREE.MeshStandardMaterial;
    if (mode === "done") {
      m.color.set(0x14532d);
      m.emissive.set(0x22c55e);
    } else if (mode === "now") {
      m.color.set(0x78350f);
      m.emissive.set(0xf59e0b);
    } else {
      m.color.set(0x7f1d1d);
      m.emissive.set(0xef4444);
    }
    m.emissiveIntensity = 1.8;
  }
  function fiberSeg(r: number, len: number, material: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), material);
    m.rotation.z = Math.PI / 2;
    return m;
  }
  /** Sisa coating berwarna (biru = core 1) di pangkal serat — penanda identitas kabel. */
  function coatingStub(): THREE.Mesh {
    return fiberSeg(0.048, 0.13, jacketBlue);
  }
  /** Sprite cahaya radial untuk busur, laser, dan kilau (tekstur putih, warna via tint). */
  function glowSprite(colorHex: number, scale: number): THREE.Sprite {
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
  function padPlate(w: number, d: number): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.02, d),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
    );
  }

  const SX = {
    strip: -1.7,
    clean: -1.0,
    cleave: -0.3,
    sleeve: 0.35,
    splicer: 1.25,
    heater: 1.95,
  };

  // ---------------------------------------------------------- 2. stripping
  const stripG = new THREE.Group();
  stripG.position.set(SX.strip, BENCH_Y, BENCH_Z);
  const stripPad = padPlate(0.6, 0.45);
  stripPad.position.y = 0.02;
  const stripFiber = fiberSeg(0.045, 0.55, jacketBlue);
  stripFiber.position.y = 0.06;
  stripFiber.visible = false;
  // kaca telanjang hasil kupasan + serpihan coating yang terkelupas
  const bareStripFiber = fiberSeg(0.028, 0.55, bareGlass);
  bareStripFiber.position.y = 0.06;
  bareStripFiber.visible = false;
  const peelChip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.1, 10),
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.5,
      transparent: true,
      opacity: 1,
    }),
  );
  peelChip.rotation.z = Math.PI / 2;
  peelChip.position.set(-0.1, 0.06, 0);
  peelChip.visible = false;
  const stripper = new THREE.Group();
  const jawB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.12), steel);
  const jawT = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.12), steel);
  jawT.position.y = 0.06;
  const jawPivot = new THREE.Group();
  jawPivot.position.set(-0.05, 0.015, 0);
  jawT.position.set(0.05, 0.045, 0);
  jawPivot.add(jawT);
  const handleA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.05), bluePlastic);
  handleA.position.set(-0.15, 0.0, 0.05);
  handleA.rotation.z = 0.25;
  const handleB = handleA.clone();
  handleB.position.z = -0.05;
  handleB.rotation.z = -0.1;
  stripper.add(jawB, jawPivot, handleA, handleB);
  stripper.position.set(-0.15, 0.08, 0);
  const stripLed = ledDot();
  stripLed.position.set(0.26, 0.05, 0.18);
  stripG.add(stripPad, stripFiber, bareStripFiber, peelChip, stripper, stripLed);
  shadowed(stripG);
  group.add(stripG);

  // ---------------------------------------------------------- 3. cleaning
  const cleanG = new THREE.Group();
  cleanG.position.set(SX.clean, BENCH_Y, BENCH_Z);
  const cleanPad = padPlate(0.6, 0.45);
  cleanPad.position.y = 0.02;
  const cleanFiberMat = bareGlass.clone();
  const cleanFiber = fiberSeg(0.028, 0.55, cleanFiberMat);
  cleanFiber.position.y = 0.06;
  cleanFiber.visible = false;
  const cleanStub = coatingStub();
  cleanStub.position.set(-0.33, 0.06, 0);
  cleanStub.visible = false;
  // semprotan alkohol: titik-titik kabut
  const sprayGeo = new THREE.BufferGeometry();
  {
    const n = 42;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = -0.25 + Math.random() * 0.5;
      arr[i * 3 + 1] = 0.06 + Math.random() * 0.22;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
    }
    sprayGeo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  }
  const sprayMat = new THREE.PointsMaterial({
    color: 0xbfe9ff,
    size: 0.035,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const spray = new THREE.Points(sprayGeo, sprayMat);
  spray.visible = false;
  const bottle = new THREE.Group();
  const bottleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.2, 14),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }),
  );
  bottleBody.position.y = 0.1;
  const bottleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10),
    bluePlastic,
  );
  bottleCap.position.y = 0.23;
  bottle.add(bottleBody, bottleCap);
  bottle.position.set(-0.22, 0.03, -0.28);
  const wipeBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.12), sleeveWhite);
  wipeBox.position.set(0.22, 0.06, -0.28);
  const wipeTissue = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.08), sleeveWhite);
  wipeTissue.position.set(0.22, 0.105, -0.28);
  const wipeMover = new THREE.Group();
  const wipeHand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.15), sleeveWhite);
  const wipeFinger = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.1, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.7 }),
  );
  wipeFinger.position.y = 0.08;
  wipeMover.add(wipeHand, wipeFinger);
  wipeMover.position.set(-0.25, 0.1, 0);
  wipeMover.visible = false;
  const cleanLed = ledDot();
  cleanLed.position.set(0.26, 0.05, 0.18);
  cleanG.add(cleanPad, cleanFiber, cleanStub, spray, bottle, wipeBox, wipeTissue, wipeMover, cleanLed);
  shadowed(cleanG);
  group.add(cleanG);

  // ---------------------------------------------------------- 4. cleaving
  const cleaveG = new THREE.Group();
  cleaveG.position.set(SX.cleave, BENCH_Y, BENCH_Z);
  const cleaveBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.34), darkPlastic);
  cleaveBody.position.y = 0.07;
  const cleaveLid = new THREE.Group();
  cleaveLid.position.set(0, 0.12, -0.17);
  const cleaveLidM = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.34), steel);
  cleaveLidM.position.set(0, 0, 0.17);
  cleaveLid.add(cleaveLidM);
  cleaveLid.rotation.x = -1.1; // terbuka
  const bladeG = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.16), steel);
  const bladeHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }),
  );
  bladeHandle.position.y = 0.085;
  bladeG.add(blade, bladeHandle);
  bladeG.position.set(0, 0.24, 0);
  const cleaveFiberL = fiberSeg(0.028, 0.2, bareGlass);
  cleaveFiberL.position.set(-0.1, 0.13, 0);
  const cleaveFiberR = fiberSeg(0.028, 0.2, bareGlass);
  cleaveFiberR.position.set(0.1, 0.13, 0);
  cleaveFiberL.visible = cleaveFiberR.visible = false;
  const cleaveStub = coatingStub();
  cleaveStub.position.set(-0.26, 0.13, 0);
  cleaveStub.visible = false;
  // potongan ujung yang jatuh setelah bilah menghantam
  const offcut = fiberSeg(
    0.028,
    0.05,
    new THREE.MeshStandardMaterial({
      color: 0xbfe9ff,
      roughness: 0.2,
      transparent: true,
      opacity: 1,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.4,
    }),
  );
  offcut.position.set(0.03, 0.13, 0);
  offcut.visible = false;
  const cleaveLed = ledDot();
  cleaveLed.position.set(0.26, 0.05, 0.18);
  cleaveG.add(cleaveBody, cleaveLid, bladeG, cleaveFiberL, cleaveFiberR, cleaveStub, offcut, cleaveLed);
  const cleaveTool = new THREE.Group(); // cleaver genggam (visual ambil)
  const cleaveToolM = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.14), steel);
  cleaveTool.add(cleaveToolM);
  cleaveTool.position.set(0, 0.05, 0.32);
  cleaveG.add(cleaveTool);
  shadowed(cleaveG);
  group.add(cleaveG);

  // ---------------------------------------------------------- 5. sleeve
  const sleeveG = new THREE.Group();
  sleeveG.position.set(SX.sleeve, BENCH_Y, BENCH_Z);
  const sleevePad = padPlate(0.55, 0.45);
  sleevePad.position.y = 0.02;
  const sleeveFiber = fiberSeg(0.028, 0.5, bareGlass);
  sleeveFiber.position.y = 0.06;
  sleeveFiber.visible = false;
  const sleeveStub = coatingStub();
  sleeveStub.position.set(-0.31, 0.06, 0);
  sleeveStub.visible = false;
  const sleevePile = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 10), sleeveWhite);
    s.rotation.z = Math.PI / 2;
    s.position.set(0, 0.05 + i * 0.001, -0.25 + i * 0.09);
    sleevePile.add(s);
  }
  const sleeveMover = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), sleeveWhite);
  sleeveMover.rotation.z = Math.PI / 2;
  sleeveMover.position.set(0.3, 0.06, 0);
  sleeveMover.visible = false;
  const sleeveLed = ledDot();
  sleeveLed.position.set(0.24, 0.05, 0.18);
  sleeveG.add(sleevePad, sleeveFiber, sleeveStub, sleevePile, sleeveMover, sleeveLed);
  shadowed(sleeveG);
  group.add(sleeveG);

  // ---------------------------------------------------------- 6. splicer
  const splicerG = new THREE.Group();
  splicerG.position.set(SX.splicer, BENCH_Y, BENCH_Z);
  const spBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.52), darkPlastic);
  spBody.position.y = 0.14;
  // layar
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 256;
  screenCanvas.height = 160;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.21),
    new THREE.MeshBasicMaterial({ map: screenTex }),
  );
  screen.position.set(-0.14, 0.35, -0.12);
  screen.rotation.x = -0.35;
  screen.rotation.y = 0.15;
  const screenBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.25, 0.03), darkPlastic);
  screenBack.position.set(-0.14, 0.345, -0.145);
  screenBack.rotation.x = -0.35;
  screenBack.rotation.y = 0.15;
  // lid transparan + V-groove + elektroda
  const spLid = new THREE.Group();
  spLid.position.set(0.1, 0.26, -0.2);
  const spLidM = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.03, 0.36),
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.4,
      roughness: 0.2,
    }),
  );
  spLidM.position.set(0, 0, 0.18);
  spLid.add(spLidM);
  spLid.rotation.x = -1.5;
  const groove = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.08), steel);
  groove.position.set(0.1, 0.27, 0.02);
  const elecL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.004, 0.12, 8), steel);
  elecL.position.set(0.1, 0.32, -0.03);
  const elecR = elecL.clone();
  elecR.position.z = 0.07;
  const spFiberMatL = bareGlass.clone();
  const spFiberMatR = bareGlass.clone();
  const spFiberL = fiberSeg(0.028, 0.22, spFiberMatL);
  spFiberL.position.set(-0.02, 0.3, 0.02);
  const spFiberR = fiberSeg(0.028, 0.22, spFiberMatR);
  spFiberR.position.set(0.22, 0.3, 0.02);
  spFiberL.visible = spFiberR.visible = false;
  const spStubL = coatingStub();
  spStubL.position.set(-0.19, 0.3, 0.02);
  spStubL.visible = false;
  const spStubR = coatingStub();
  spStubR.position.set(0.39, 0.3, 0.02);
  spStubR.visible = false;
  const spJoint = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xbef264, transparent: true, opacity: 0.9 }),
  );
  spJoint.position.set(0.1, 0.3, 0.02);
  spJoint.visible = false;
  // busur listrik: 3 garis zigzag + sorot cahaya
  function makeArc(colorHex: number): THREE.Line {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      pts.push(new THREE.Vector3(0.1, 0.3 + (i / 10 - 0.5) * 0.12, 0.02));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 }),
    );
    line.visible = false;
    return line;
  }
  const arcLines = [makeArc(0xffffff), makeArc(0x67e8f9), makeArc(0x3b82f6)];
  const arcGlow = glowSprite(0x67e8f9, 0.5);
  arcGlow.position.set(0.1, 0.3, 0.02);
  const vflGlow = glowSprite(0xef4444, 0.42);
  vflGlow.position.set(0.1, 0.3, 0.02);
  const arcLight = new THREE.PointLight(0x67e8f9, 0, 3.5, 2);
  arcLight.position.set(0.1, 0.45, 0.02);
  const spLed = ledDot();
  spLed.position.set(0.32, 0.3, 0.2);
  splicerG.add(
    spBody, screenBack, screen, spLid, groove, elecL, elecR,
    spFiberL, spFiberR, spStubL, spStubR, spJoint,
    arcLines[0], arcLines[1], arcLines[2], arcGlow, vflGlow, arcLight, spLed,
  );
  shadowed(splicerG);
  group.add(splicerG);

  function drawScreen(mode: "idle" | "align" | "arc" | "done", p = 0) {
    const ctx = screenCanvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#04121f";
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = "#1e3a5f";
    for (let i = 0; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 160);
      ctx.stroke();
    }
    // dua ujung serat
    const gap = mode === "idle" ? 30 : mode === "align" ? 30 * (1 - p) : mode === "arc" ? 2 : 0;
    ctx.fillStyle = "#7dd3fc";
    ctx.fillRect(30, 74, 80 - gap / 2, 12);
    ctx.fillRect(146 + gap / 2, 74, 80, 12);
    if (mode === "arc") {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(128, 80, 14 + Math.random() * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#67e8f9";
      ctx.font = "bold 20px system-ui";
      ctx.fillText("ARC!", 108, 50);
    }
    ctx.font = "bold 17px system-ui";
    if (mode === "idle") {
      ctx.fillStyle = "#fbbf24";
      ctx.fillText("READY — TUTUP LID", 28, 130);
    } else if (mode === "align") {
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText("ALIGNING…", 78, 130);
    } else if (mode === "done") {
      ctx.fillStyle = "#4ade80";
      ctx.fillText("0,02 dB  ✓ OK", 62, 130);
    }
    screenTex.needsUpdate = true;
  }
  drawScreen("idle");

  // ---------------------------------------------------------- 7. heater
  const heaterG = new THREE.Group();
  heaterG.position.set(SX.heater, BENCH_Y, BENCH_Z);
  const heatBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.42), darkPlastic);
  heatBody.position.y = 0.12;
  const heatSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.02, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1 }),
  );
  heatSlot.position.y = 0.225;
  const heatGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0 }),
  );
  heatGlow.rotation.x = -Math.PI / 2;
  heatGlow.position.y = 0.235;
  const heatLid = new THREE.Group();
  heatLid.position.set(0, 0.22, -0.21);
  const heatLidM = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.42), steel);
  heatLidM.position.set(0, 0, 0.21);
  heatLid.add(heatLidM);
  heatLid.rotation.x = -1.4;
  const HEAT_HOVER = 0.38;
  const HEAT_SLOT = 0.245;
  const heatFiber = fiberSeg(0.028, 0.5, bareGlass);
  heatFiber.position.y = HEAT_HOVER;
  heatFiber.visible = false;
  const heatStub = coatingStub();
  heatStub.position.set(-0.31, HEAT_HOVER, 0);
  heatStub.visible = false;
  const heatSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10),
    sleeveWhite,
  );
  heatSleeve.rotation.z = Math.PI / 2;
  heatSleeve.position.y = HEAT_HOVER;
  heatSleeve.visible = false;
  const heatLed = ledDot();
  heatLed.position.set(0.2, 0.26, 0.18);
  heaterG.add(heatBody, heatSlot, heatGlow, heatLid, heatFiber, heatStub, heatSleeve, heatLed);
  shadowed(heaterG);
  group.add(heaterG);

  // ---------------------------------------------------------- 1. rak kabel
  const rackG = new THREE.Group();
  rackG.position.set(-4.3, 0, -2.7);
  const rackFrameMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.5, metalness: 0.4 });
  for (const px of [-0.55, 0.55]) {
    for (const pz of [-0.25, 0.25]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.9, 0.07), rackFrameMat);
      post.position.set(px, 0.95, pz);
      rackG.add(post);
    }
  }
  for (const sy of [0.35, 0.95, 1.55]) {
    const shelfM = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 0.6), rackFrameMat);
    shelfM.position.y = sy;
    rackG.add(shelfM);
  }
  // hitam = stok dropcore, kuning = SM (diambil tahap 1), aqua = MM
  const coilCols = [0x1f2937, 0xfacc15, 0x22d3ee];
  const rackCoils: THREE.Mesh[] = [];
  coilCols.forEach((c, i) => {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.07, 10, 24),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }),
    );
    coil.position.set(-0.3 + i * 0.3, 1.15, 0);
    coil.rotation.y = Math.PI / 2.4;
    rackG.add(coil);
    rackCoils.push(coil);
  });
  const smLabel = makeLabel("SM OS2 9/125", { scale: 0.002, fg: "#fde68a" });
  smLabel.position.set(0, 1.5, 0.1);
  const mmLabel = makeLabel("MM OM4 50/125", { scale: 0.002, fg: "#a5f3fc" });
  mmLabel.position.set(0.33, 1.5, 0.1);
  const dropBox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 }));
  dropBox.position.set(0, 0.53, 0);
  rackG.add(dropBox);
  const rackLed = ledDot();
  rackLed.position.set(0.55, 1.7, 0.25);
  rackG.add(rackLed, smLabel, mmLabel);
  shadowed(rackG);
  group.add(rackG);

  // ---------------------------------------------------------- 8. ODP + tray
  const odpG = new THREE.Group();
  odpG.position.set(4.0, 0, -2.6);
  const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.0, 10), legMat);
  standPole.position.y = 0.5;
  // kabinet ODP berdinding 5 sisi — depan terbuka agar interior terlihat
  const odpShell = new THREE.Group();
  odpShell.position.y = 1.5;
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  function shellPanel(w: number, h: number, d: number, x: number, y: number, z: number): void {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shellMat);
    p.position.set(x, y, z);
    odpShell.add(p);
  }
  shellPanel(0.85, 1.0, 0.04, 0, 0, -0.19); // belakang
  shellPanel(0.85, 0.04, 0.42, 0, 0.48, 0); // atas
  shellPanel(0.85, 0.04, 0.42, 0, -0.48, 0); // bawah
  shellPanel(0.04, 1.0, 0.42, -0.405, 0, 0); // kiri
  shellPanel(0.04, 1.0, 0.42, 0.405, 0, 0); // kanan
  const odpDoor = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.95, 0.04), new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.6 }));
  // pintu terbuka penuh menempel di sisi kiri agar tidak menutupi interior
  odpDoor.position.set(-0.5, 1.5, -0.1);
  odpDoor.rotation.y = Math.PI / 2;
  const trayM = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
  trayM.position.set(0, 1.28, 0.05);
  // dudukan splice (4 slot) di atas tray
  for (let i = 0; i < 4; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.24), steel);
    slot.position.set(-0.21 + i * 0.14, 1.33, 0.05);
    odpG.add(slot);
  }
  const coilG = new THREE.Group();
  coilG.position.set(-0.05, 1.36, 0.05);
  for (let i = 0; i < 3; i++) {
    const loop = new THREE.Mesh(
      new THREE.TorusGeometry(0.11 - i * 0.012, 0.016, 8, 24),
      bareGlass,
    );
    loop.rotation.x = Math.PI / 2;
    loop.position.y = i * 0.022;
    coilG.add(loop);
  }
  coilG.visible = false;
  const splitterM = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
  splitterM.position.set(0.15, 1.62, 0.05);
  // adapter SC + pigtail berwarna (tray → adapter) + drop ke ONT
  const adapterMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 });
  for (const az of [-0.02, 0.12]) {
    const ad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), adapterMat);
    ad.position.set(0.33, 1.5, az);
    odpG.add(ad);
  }
  function pigtail(colorHex: number, z: number): void {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, 1.36, z),
      new THREE.Vector3(0.22, 1.4, z),
      new THREE.Vector3(0.3, 1.5, z),
    ]);
    odpG.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.012, 6),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5 })));
  }
  pigtail(0x2563eb, -0.02);
  pigtail(0x16a34a, 0.12);
  const dropCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.33, 1.46, 0.05),
    new THREE.Vector3(0.3, 1.2, 0.06),
    new THREE.Vector3(0.12, 1.02, 0.05),
  ]);
  odpG.add(new THREE.Mesh(new THREE.TubeGeometry(dropCurve, 16, 0.014, 6),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 })));
  const losLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 2 }),
  );
  losLed.position.set(-0.25, 1.72, 0.22);
  const losLabel = makeLabel("LOS", { scale: 0.0022 });
  losLabel.position.set(-0.25, 1.86, 0.22);
  const trayLabel = makeLabel("Splice tray", { scale: 0.0018 });
  trayLabel.position.set(-0.05, 1.2, 0.3);
  const splLabel = makeLabel("Splitter 1:8", { scale: 0.0018 });
  splLabel.position.set(0.15, 1.74, 0.2);
  const ontLabel = makeLabel("ONT", { scale: 0.0018 });
  ontLabel.position.set(-0.22, 0.95, 0.2);
  const ontBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.25), darkPlastic);
  ontBox.position.set(0, 0.95, 0);
  const odpLamp = new THREE.PointLight(0xfff2cc, 3.5, 3, 1.8);
  odpLamp.position.set(0, 1.7, 0.5);
  odpG.add(standPole, odpShell, odpDoor, trayM, coilG, splitterM, losLed, losLabel,
    trayLabel, splLabel, ontLabel, ontBox, odpLamp);
  // jalur cahaya tray → splitter → adapter → ONT (untuk tahap 8 & VFL)
  const odpPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.05, 1.38, 0.05),
    new THREE.Vector3(0.12, 1.5, 0.05),
    new THREE.Vector3(0.15, 1.62, 0.05),
    new THREE.Vector3(0.3, 1.55, 0.05),
    new THREE.Vector3(0.33, 1.46, 0.05),
    new THREE.Vector3(0.28, 1.2, 0.06),
    new THREE.Vector3(0.1, 1.03, 0.05),
  ]);
  const odpPulse = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
  );
  odpPulse.visible = false;
  odpG.add(odpPulse);
  const odpPulseGlow = glowSprite(0x4ade80, 0.3);
  odpG.add(odpPulseGlow);
  let manualPulseT = -1; // -1 = mati; 0..1 = berjalan
  function pulseFire(colorHex: number): void {
    (odpPulse.material as THREE.MeshBasicMaterial).color.set(colorHex);
    (odpPulseGlow.material as THREE.SpriteMaterial).color.set(colorHex);
    manualPulseT = 0;
  }
  shadowed(odpG);
  group.add(odpG);

  // ---------------------------------------------------------- kereta troubleshoot
  const cartG = new THREE.Group();
  cartG.position.set(2.9, 0, 0.9);
  const cartFrame = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.5, metalness: 0.4 });
  for (const px of [-0.35, 0.35]) {
    for (const pz of [-0.22, 0.22]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), cartFrame);
      post.position.set(px, 0.5, pz);
      cartG.add(post);
    }
  }
  for (const sy of [0.12, 0.5, 0.88]) {
    const shelfM = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.54), cartFrame);
    shelfM.position.y = sy;
    cartG.add(shelfM);
  }
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 });
  for (const px of [-0.32, 0.32]) {
    for (const pz of [-0.2, 0.2]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(px, 0.05, pz);
      cartG.add(wheel);
    }
  }
  // VFL: pulpen laser merah
  const vflPen = new THREE.Group();
  const vflBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.17, 12),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
  );
  const vflTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.05, 10),
    new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
      roughness: 0.3,
    }),
  );
  vflTip.position.y = -0.11;
  const vflClip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.1, 0.02), steel);
  vflClip.position.set(0.025, 0.02, 0);
  vflPen.add(vflBody, vflTip, vflClip);
  vflPen.rotation.z = Math.PI / 2;
  vflPen.position.set(-0.16, 0.95, 0.08);
  // OPM: meter kuning berlayar
  const opmMeter = new THREE.Group();
  const opmBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.05, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }),
  );
  const opmScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.09, 0.07),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
  );
  opmScreen.rotation.x = -Math.PI / 2;
  opmScreen.position.set(0, 0.026, -0.04);
  const opmPort = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 10), darkPlastic);
  opmPort.position.set(0, 0.02, 0.11);
  opmPort.rotation.x = Math.PI / 2;
  opmMeter.add(opmBody, opmScreen, opmPort);
  opmMeter.position.set(0.17, 0.93, -0.05);
  const cartLabel = makeLabel("Troubleshoot: VFL + OPM", { scale: 0.0024 });
  cartLabel.position.set(0, 1.35, 0);
  cartG.add(vflPen, opmMeter, cartLabel);
  shadowed(cartG);
  group.add(cartG);

  // ---------------------------------------------------------- label stasiun
  const labels: Array<[string, number, number, number]> = [
    ["1 • Rak Kabel", -4.3, 2.25, -2.7],
    ["2 • Stripping", SX.strip, 1.75, BENCH_Z],
    ["3 • Cleaning", SX.clean, 1.75, BENCH_Z],
    ["4 • Cleaving", SX.cleave, 1.75, BENCH_Z],
    ["5 • Sleeve", SX.sleeve, 1.75, BENCH_Z],
    ["6 • Fusion Splicer", SX.splicer, 1.85, BENCH_Z],
    ["7 • Heater", SX.heater, 1.75, BENCH_Z],
    ["8 • ODP + Uji", 4.0, 2.35, -2.6],
  ];
  const stationLabels: THREE.Sprite[] = [];
  for (const [txt, x, y, z] of labels) {
    const lb = makeLabel(txt, { scale: 0.0026 });
    lb.position.set(x, y, z);
    group.add(lb);
    stationLabels.push(lb);
  }

  // ---------------------------------------------------------- properti ruangan
  // bangku
  const stool = new THREE.Group();
  stool.position.set(-1.4, 0, 0.6);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 16), darkPlastic);
  seat.position.y = 0.55;
  stool.add(seat);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), steel);
    leg.position.set(Math.cos(a) * 0.15, 0.27, Math.sin(a) * 0.15);
    stool.add(leg);
  }
  shadowed(stool);
  group.add(stool);
  // gulungan kabel besar di sudut
  function drum(x: number, z: number, c: number) {
    const d = new THREE.Group();
    d.position.set(x, 0, z);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.5, 18),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }),
    );
    core.position.y = 0.42;
    const fMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.8 });
    for (const fy of [0.12, 0.72]) {
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 18), fMat);
      fl.position.y = fy;
      d.add(fl);
    }
    d.add(core);
    shadowed(d);
    return d;
  }
  group.add(drum(4.3, 2.9, 0x1f2937), drum(-4.4, 2.9, 0x374151));
  // APAR
  const apar = new THREE.Group();
  apar.position.set(4.85, 0, 0.6);
  const aparBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
  );
  aparBody.position.y = 0.45;
  apar.add(aparBody);
  group.add(apar);

  // ---------------------------------------------------------- marker target
  const targetMarker = makeFloorMarker(0.55, 0xf59e0b);
  targetMarker.visible = false;
  group.add(targetMarker);

  // ------------------------------------------------------------------ API
  const leds = [rackLed, stripLed, cleanLed, cleaveLed, sleeveLed, spLed, heatLed, losLed];

  function setToolVisible(tool: ToolId, vis: boolean): void {
    if (tool === "stripper") stripper.visible = vis;
    else if (tool === "wipe") {
      wipeBox.visible = vis;
      wipeTissue.visible = vis;
    } else if (tool === "cleaver") cleaveTool.visible = vis;
    else if (tool === "sleeve") sleevePile.visible = vis;
    else if (tool === "kabel") rackCoils[1].visible = vis;
    else if (tool === "vfl") vflPen.visible = vis;
    else if (tool === "opm") opmMeter.visible = vis;
  }

  function setStationState(stepIdx: number, done: boolean[]): void {
    // stepIdx: tahap aktif (0..7), 8 = selesai semua
    for (let i = 0; i < 8; i++) {
      const mode = done[i] ? "done" : i === stepIdx ? "now" : "todo";
      if (i < 7) setLed(leds[i], mode);
    }
    const reached = (step: number) => stepIdx >= step || done[step];
    // strip: sebelum dikupas berjaket biru, sesudahnya kaca telanjang
    stripFiber.visible = stepIdx === 1 && !done[1];
    bareStripFiber.visible = done[1];
    peelChip.visible = false;
    cleanFiber.visible = cleanStub.visible = reached(2);
    cleanFiberMat.emissiveIntensity = done[2] ? 0.9 : 0.35;
    spray.visible = false;
    cleaveFiberL.visible = cleaveFiberR.visible = cleaveStub.visible = reached(3);
    cleaveFiberR.position.x = done[3] ? 0.24 : 0.1;
    offcut.visible = false;
    sleeveFiber.visible = sleeveStub.visible = reached(4);
    spFiberL.visible = spFiberR.visible = spStubL.visible = spStubR.visible = reached(5);
    heatFiber.visible = heatStub.visible = heatSleeve.visible = reached(6);
    heatFiber.position.y = HEAT_HOVER;
    heatStub.position.y = HEAT_HOVER;
    heatSleeve.position.y = HEAT_HOVER;
    coilG.visible = done[7];
    odpPulse.visible = false;
    odpPulseGlow.visible = false;
    manualPulseT = -1;
    for (const a of arcLines) a.visible = false;
    arcGlow.visible = false;
    vflGlow.visible = false;
    rackCoils[1].visible = stepIdx < 1 && !done[0];
    if (done[5]) {
      drawScreen("done");
      spJoint.visible = true;
      spLid.rotation.x = 0;
    } else if (stepIdx < 5) {
      drawScreen("idle");
      spJoint.visible = false;
      spLid.rotation.x = -1.5;
    }
    if (done[6]) {
      heatLid.rotation.x = 0;
      (heatGlow.material as THREE.MeshBasicMaterial).opacity = 0;
    } else if (stepIdx < 6) {
      heatLid.rotation.x = -1.4;
    }
    if (stepIdx < 3) cleaveLid.rotation.x = -1.1;
    else if (done[3]) cleaveLid.rotation.x = 0;
    // kembalikan posisi alat gerak ke awal
    stripper.position.set(-0.15, 0.08, 0);
    jawPivot.rotation.z = 0;
    wipeMover.position.set(-0.25, 0.1, 0);
    wipeMover.visible = false;
    bladeG.position.y = 0.24;
    sleeveMover.visible = false;
    sleeveMover.position.x = 0.3;
    spFiberL.position.x = done[5] ? -0.02 : -0.08;
    spFiberR.position.x = done[5] ? 0.22 : 0.28;
    spJoint.scale.setScalar(1);
  }

  let screenMode = "";
  const tmpPulse = new THREE.Vector3();
  function setWork(station: StationId | null, p: number): void {
    // reset efek transien
    for (const a of arcLines) a.visible = false;
    arcGlow.visible = false;
    arcLight.intensity = 0;
    wipeMover.visible = false;
    spray.visible = false;
    offcut.visible = false;
    sleeveMover.visible = false;
    peelChip.visible = false;
    odpPulse.visible = false;
    odpPulseGlow.visible = false;
    (heatGlow.material as THREE.MeshBasicMaterial).opacity = 0;
    if (!station) return;
    const c = Math.min(1, Math.max(0, p));
    if (station === "strip") {
      // jepit lalu tarik: coating terkelupas, kaca telanjang tersisa
      jawPivot.rotation.z = c < 0.15 ? -0.55 * (c / 0.15) : -0.55;
      stripper.position.x = -0.15 + Math.max(0, c - 0.15) * 0.42;
      stripFiber.visible = c < 0.55;
      bareStripFiber.visible = c >= 0.4;
      peelChip.visible = c > 0.15 && c < 0.9;
      peelChip.position.x = -0.1 + Math.max(0, c - 0.15) * 0.6;
      (peelChip.material as THREE.MeshStandardMaterial).opacity = c > 0.7 ? 1 - (c - 0.7) / 0.2 : 1;
    } else if (station === "clean") {
      // semprot alkohol dulu, lalu usap sekali tarik; serat makin berkilau
      spray.visible = c > 0.02 && c < 0.35;
      sprayMat.opacity = c < 0.35 ? 0.9 - c : 0;
      spray.rotation.y = c * 2;
      wipeMover.visible = c > 0.3;
      const w = Math.min(1, (c - 0.3) / 0.6);
      wipeMover.position.x = -0.25 + w * 0.5;
      wipeMover.position.y = 0.1 + Math.sin(w * Math.PI) * 0.01;
      cleanFiberMat.emissiveIntensity = 0.35 + c * 1.3;
    } else if (station === "cleave") {
      // tutup lid, bilah menghantam, ujung putus jatuh, gap terlihat
      cleaveLid.rotation.x = -1.1 * (1 - Math.min(1, c * 2.5));
      if (c < 0.42) bladeG.position.y = 0.24;
      else if (c < 0.52) bladeG.position.y = 0.24 - ((c - 0.42) / 0.1) * 0.13;
      else if (c < 0.7) bladeG.position.y = 0.11;
      else bladeG.position.y = 0.11 + Math.min(1, (c - 0.7) / 0.2) * 0.13;
      const cut = Math.max(0, (c - 0.5) / 0.5);
      cleaveFiberR.position.x = 0.1 + cut * 0.14;
      offcut.visible = c > 0.5 && c < 0.95;
      offcut.position.y = 0.13 - Math.max(0, c - 0.5) * 0.24;
      offcut.position.x = 0.03 + cut * 0.05;
      (offcut.material as THREE.MeshStandardMaterial).opacity = c > 0.8 ? 1 - (c - 0.8) / 0.15 : 1;
    } else if (station === "sleeve") {
      sleeveMover.visible = true;
      sleeveMover.position.x = 0.3 - c * 0.3;
    } else if (station === "splicer") {
      spLid.rotation.x = -1.5 * (1 - Math.min(1, c * 3));
      const gap = Math.max(0, 0.06 * (1 - c * 2.2));
      spFiberL.position.x = -0.02 - gap;
      spFiberR.position.x = 0.22 + gap;
      if (c > 0.42 && c < 0.68) {
        for (const line of arcLines) {
          line.visible = Math.random() > 0.2;
          const pts = line.geometry.getAttribute("position") as THREE.BufferAttribute;
          for (let i = 0; i < pts.count; i++) {
            pts.setX(i, 0.1 + (Math.random() - 0.5) * 0.045);
            pts.setZ(i, 0.02 + (Math.random() - 0.5) * 0.045);
          }
          pts.needsUpdate = true;
        }
        arcGlow.visible = true;
        arcGlow.scale.setScalar(0.4 + Math.random() * 0.25);
        arcLight.intensity = 10 + Math.random() * 16;
      }
      spJoint.visible = c >= 0.68;
      if (c >= 0.68) spJoint.scale.setScalar(1 + Math.sin(c * 40) * 0.25);
      const mode = c < 0.35 ? "align" : c < 0.68 ? "arc" : "done";
      const key = `${mode}-${Math.floor(c * 8)}`;
      if (key !== screenMode) {
        screenMode = key;
        drawScreen(mode, Math.min(1, c * 2.5));
      }
    } else if (station === "heater") {
      // masukkan sleeve ke slot → tutup → panaskan → buka → angkat
      const dip = c < 0.15 ? c / 0.15 : c > 0.85 ? 1 - (c - 0.85) / 0.15 : 1;
      const y = HEAT_HOVER + (HEAT_SLOT - HEAT_HOVER) * dip;
      heatFiber.position.y = y;
      heatStub.position.y = y;
      heatSleeve.position.y = y;
      const lidOpen =
        c < 0.1 ? 1 : c < 0.3 ? 1 - (c - 0.1) / 0.2 : c > 0.85 ? (c - 0.85) / 0.15 : 0;
      heatLid.rotation.x = -1.4 * Math.min(1, Math.max(0, lidOpen));
      (heatGlow.material as THREE.MeshBasicMaterial).opacity =
        c > 0.25 && c < 0.85 ? 0.35 + Math.sin(c * 30) * 0.2 : 0;
      const s = 1 - Math.max(0, c - 0.2) * 0.11;
      heatSleeve.scale.set(s, 1, s);
    } else if (station === "tray") {
      // lingkarkan serat ke tray, lalu cahaya hijau mengalir ke ONT
      coilG.visible = true;
      coilG.scale.setScalar(Math.min(1, c * 2.2));
      if (c > 0.45) {
        const u = Math.min(1, (c - 0.45) / 0.5);
        odpPath.getPointAt(u, tmpPulse);
        odpPulse.position.copy(tmpPulse);
        odpPulseGlow.position.copy(tmpPulse);
        (odpPulse.material as THREE.MeshBasicMaterial).color.set(0x4ade80);
        (odpPulseGlow.material as THREE.SpriteMaterial).color.set(0x4ade80);
        odpPulse.visible = true;
        odpPulseGlow.visible = true;
      }
    } else if (station === "rak") {
      rackCoils[1].position.y = 1.15 + Math.sin(c * Math.PI) * 0.15;
    }
  }

  function setSplicerVfl(on: boolean): void {
    vflGlow.visible = on;
    const e = on ? 0xef4444 : 0x38bdf8;
    spFiberMatL.emissive.set(e);
    spFiberMatR.emissive.set(e);
    spFiberMatL.emissiveIntensity = on ? 1.4 : 0.35;
    spFiberMatR.emissiveIntensity = on ? 1.4 : 0.35;
  }

  function setComplete(on: boolean): void {
    const m = losLed.material as THREE.MeshStandardMaterial;
    if (on) {
      m.color.set(0x14532d);
      m.emissive.set(0x22c55e);
      setLed(rackLed, "done");
    } else {
      m.color.set(0x7f1d1d);
      m.emissive.set(0xef4444);
    }
    m.emissiveIntensity = 2;
  }

  function buildHeldProp(tool: ToolId): THREE.Group {
    const g = new THREE.Group();
    if (tool === "kabel") {
      // gulungan jaket kuning SM + ekor core biru
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.035, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }),
      );
      const tail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 }),
      );
      tail.rotation.z = Math.PI / 2.3;
      tail.position.set(0.1, -0.08, 0);
      g.add(coil, tail);
    } else if (tool === "vfl") {
      const pen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.17, 10),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
      );
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        new THREE.MeshStandardMaterial({
          color: 0x450a0a,
          emissive: 0xef4444,
          emissiveIntensity: 2.5,
        }),
      );
      tip.position.y = -0.1;
      g.add(pen, tip);
    } else if (tool === "opm") {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.04, 0.15),
        new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }),
      );
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.07, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
      );
      scr.rotation.x = -Math.PI / 2;
      scr.position.set(0, 0.021, -0.02);
      g.add(body, scr);
    } else if (tool === "stripper") {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.05), bluePlastic);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.04), steel);
      b.position.x = 0.08;
      g.add(a, b);
    } else if (tool === "wipe") {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.08), sleeveWhite);
      g.add(w);
    } else if (tool === "cleaver") {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.09), steel);
      g.add(c);
    } else if (tool === "lancable") {
      // gulungan UTP biru + konektor RJ45 kuning
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.09, 0.032, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 }),
      );
      const plug = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.035, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
      );
      plug.position.set(0.09, -0.07, 0);
      g.add(coil, plug);
    } else if (tool === "patchcord") {
      // gulungan patch cord kuning
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.07, 0.026, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }),
      );
      const plug = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.032, 0.028),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }),
      );
      plug.position.set(0.07, -0.06, 0);
      g.add(coil, plug);
    } else if (tool === "lantester") {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.035, 0.13),
        new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 }),
      );
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.06, 0.05),
        new THREE.MeshBasicMaterial({ color: 0x22c55e }),
      );
      scr.rotation.x = -Math.PI / 2;
      scr.position.set(0, 0.018, -0.02);
      g.add(body, scr);
    } else {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), sleeveWhite);
      s.rotation.z = Math.PI / 2;
      g.add(s);
    }
    g.rotation.x = 0.4;
    return g;
  }

  function setLabelsVisible(vis: boolean): void {
    for (const lb of stationLabels) lb.visible = vis;
  }

  function updateTarget(pos: THREE.Vector3 | null, t: number): void {
    targetMarker.visible = pos !== null;
    if (!pos) return;
    targetMarker.position.set(pos.x, 0, pos.z);
    const s = 1 + Math.sin(t * 4) * 0.12;
    targetMarker.scale.setScalar(s);
    (targetMarker.userData.ring as THREE.Mesh).rotation.z = t * 0.8;
  }

  const manualPulsePos = new THREE.Vector3();
  function updateAmbient(t: number, dt: number): void {
    // kedip LED yang sedang aktif
    const pulse = 1.3 + Math.sin(t * 5) * 0.7;
    for (const led of leds) {
      const m = led.material as THREE.MeshStandardMaterial;
      if (m.emissive.getHex() === 0xf59e0b) m.emissiveIntensity = pulse;
    }
    benchLight.intensity = 18 + Math.sin(t * 7.3) * 0.4;
    tvLabScreenMat.emissiveIntensity = 1.25 + Math.sin(t * 12) * 0.08;
    // pulsa manual (VFL): berjalan sekali lalu mati
    if (manualPulseT >= 0) {
      manualPulseT += dt / 1.4;
      if (manualPulseT >= 1) {
        manualPulseT = -1;
        odpPulse.visible = false;
        odpPulseGlow.visible = false;
      } else {
        odpPath.getPointAt(manualPulseT, manualPulsePos);
        odpPulse.position.copy(manualPulsePos);
        odpPulseGlow.position.copy(manualPulsePos);
        odpPulse.visible = true;
        odpPulseGlow.visible = true;
      }
    }
  }

  const CART = new THREE.Vector3(2.9, 0, 0.9);
  const stations: StationDef[] = [
    { id: "rak", stepNo: 1, pos: new THREE.Vector3(-3.55, 0, -2.0), r: 1.35, camPos: new THREE.Vector3(-3.3, 1.9, -0.9), camLook: new THREE.Vector3(-4.3, 1.0, -2.7) },
    { id: "strip", stepNo: 2, pos: new THREE.Vector3(SX.strip, 0, -1.95), r: 1.0, camPos: new THREE.Vector3(SX.strip, 2.1, -1.6), camLook: new THREE.Vector3(SX.strip, 0.95, -2.85) },
    { id: "clean", stepNo: 3, pos: new THREE.Vector3(SX.clean, 0, -1.95), r: 1.0, camPos: new THREE.Vector3(SX.clean, 2.1, -1.6), camLook: new THREE.Vector3(SX.clean, 0.95, -2.85) },
    { id: "cleave", stepNo: 4, pos: new THREE.Vector3(SX.cleave, 0, -1.95), r: 1.0, camPos: new THREE.Vector3(SX.cleave, 2.1, -1.6), camLook: new THREE.Vector3(SX.cleave, 0.95, -2.85) },
    { id: "sleeve", stepNo: 5, pos: new THREE.Vector3(SX.sleeve, 0, -1.95), r: 1.0, camPos: new THREE.Vector3(SX.sleeve, 2.1, -1.6), camLook: new THREE.Vector3(SX.sleeve, 0.95, -2.85) },
    { id: "splicer", stepNo: 6, pos: new THREE.Vector3(SX.splicer, 0, -1.95), r: 1.05, camPos: new THREE.Vector3(SX.splicer, 2.15, -1.5), camLook: new THREE.Vector3(SX.splicer, 1.0, -2.85) },
    { id: "heater", stepNo: 7, pos: new THREE.Vector3(SX.heater, 0, -1.95), r: 1.0, camPos: new THREE.Vector3(SX.heater, 2.1, -1.6), camLook: new THREE.Vector3(SX.heater, 0.95, -2.85) },
    { id: "tray", stepNo: 8, pos: new THREE.Vector3(3.35, 0, -1.9), r: 1.35, camPos: new THREE.Vector3(3.1, 2.0, -0.9), camLook: new THREE.Vector3(4.0, 1.4, -2.6) },
    { id: "cart", stepNo: 0, pos: CART.clone(), r: 1.15, camPos: new THREE.Vector3(2.9, 1.9, -0.3), camLook: new THREE.Vector3(2.9, 0.9, 0.9) },
    { id: "beanbag", stepNo: 0, pos: new THREE.Vector3(-8.3, 0, -2.3), r: 1.5, camPos: new THREE.Vector3(-8.3, 1.8, -0.9), camLook: new THREE.Vector3(-8.3, 0.5, -2.6) },
    { id: "sofaLab", stepNo: 0, pos: new THREE.Vector3(-10.0, 0, -0.25), r: 0.9, camPos: new THREE.Vector3(-8.9, 1.7, -0.7), camLook: new THREE.Vector3(-10.6, 0.9, 0.9) },
    { id: "tvLab", stepNo: 0, pos: new THREE.Vector3(-10.5, 0, 0.9), r: 1.5, camPos: new THREE.Vector3(-10.5, 1.7, -0.3), camLook: new THREE.Vector3(-10.5, 0.9, 1.4) },
    { id: "officePc", stepNo: 0, pos: new THREE.Vector3(-8.3, 0, 3.35), r: 1.15, camPos: new THREE.Vector3(-8.3, 1.7, 3.7), camLook: new THREE.Vector3(-8.3, 1.0, 2.65) },
    { id: "stickyBoard", stepNo: 0, pos: new THREE.Vector3(-8.3, 0, 4.5), r: 1.3, camPos: new THREE.Vector3(-8.3, 1.7, 3.4), camLook: new THREE.Vector3(-8.3, 1.6, 5.2) },
  ];

  return {
    group,
    stations,
    colliders: [
      { minX: -2.5, maxX: 2.5, minZ: -3.5, maxZ: -2.2 }, // meja
      { minX: -5.0, maxX: -3.55, minZ: -3.2, maxZ: -2.15 }, // rak
      { minX: 3.35, maxX: 5.0, minZ: -3.2, maxZ: -2.05 }, // ODP
      { minX: -1.75, maxX: -1.05, minZ: 0.25, maxZ: 0.95 }, // bangku
      { minX: 3.75, maxX: 4.85, minZ: 2.35, maxZ: 3.45 }, // drum kanan
      { minX: -4.95, maxX: -3.85, minZ: 2.35, maxZ: 3.45 }, // drum kiri
      { minX: 2.45, maxX: 3.35, minZ: 0.45, maxZ: 1.35 }, // kereta troubleshoot
      { minX: -5.2, maxX: -0.8, minZ: 4.1, maxZ: 4.3 }, // kaca depan kiri
      { minX: 0.8, maxX: 5.2, minZ: 4.1, maxZ: 4.3 }, // kaca depan kanan
      { minX: -11.5, maxX: -11.3, minZ: -3.7, maxZ: 5.5 }, // aneks barat
      { minX: -11.5, maxX: -5.1, minZ: -3.7, maxZ: -3.5 }, // aneks utara
      { minX: -11.5, maxX: -5.1, minZ: 5.3, maxZ: 5.5 }, // aneks selatan
      { minX: -5.3, maxX: -5.1, minZ: 4.2, maxZ: 5.5 }, // aneks timur perluasan office
      { minX: -11.4, maxX: -9.4, minZ: -1.1, maxZ: -0.9 }, // sekat chill
      { minX: -7.1, maxX: -5.2, minZ: -1.1, maxZ: -0.9 }, // sekat chill
      { minX: -11.4, maxX: -9.4, minZ: 1.5, maxZ: 1.7 }, // sekat office
      { minX: -7.1, maxX: -5.2, minZ: 1.5, maxZ: 1.7 }, // sekat office
      { minX: -8.65, maxX: -7.95, minZ: -3.3, maxZ: -2.6 }, // meja chill
      { minX: -11.0, maxX: -9.0, minZ: -0.9, maxZ: -0.7 }, // sandaran sofa lab
      { minX: -10.55, maxX: -9.45, minZ: 0.175, maxZ: 0.725 }, // meja kopi lab
      { minX: -11.25, maxX: -9.75, minZ: 1.0, maxZ: 1.5 }, // konsol TV lab
      { minX: -9.15, maxX: -7.45, minZ: 2.35, maxZ: 3.05 }, // meja office
      { minX: -11.3, maxX: -10.5, minZ: 2.95, maxZ: 4.15 }, // rak buku office
    ],
    bounds: { minX: -4.9, maxX: 4.9, minZ: -3.25, maxZ: 3.9 },
    setToolVisible,
    setStationState,
    setWork,
    setComplete,
    buildHeldProp,
    updateTarget,
    updateAmbient,
    setLabelsVisible,
    pulseFire,
    setSplicerVfl,
    cycleTvLab,
    tvLabNames,
    refreshStickyBoard,
  };
}

// ---------------------------------------------------------------- poster SOP
function drawPoster(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 560;
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia");
  ctx.fillStyle = "#0b1526";
  ctx.fillRect(0, 0, 512, 560);
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(0, 0, 512, 84);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 34px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("SOP FUSION SPLICING", 256, 55);
  const rows = [
    "1. Siapkan kabel dropcore",
    "2. Kupas coating (strip)",
    "3. Bersihkan alkohol 99%",
    "4. Potong presisi (cleave)",
    "5. Pasang sleeve DULU",
    "6. Splice — target ≤ 0,05 dB",
    "7. Heat shrink + dinginkan",
    "8. Tray rapi, LOS hijau ✓",
  ];
  ctx.textAlign = "left";
  rows.forEach((r, i) => {
    ctx.fillStyle = i % 2 === 0 ? "#13233c" : "#0f1d33";
    ctx.fillRect(24, 104 + i * 54, 464, 48);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 24px system-ui";
    ctx.fillText(r, 44, 136 + i * 54);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function disposeLab(refs: WorldRefs): void {
  disposeObject(refs.group);
}
