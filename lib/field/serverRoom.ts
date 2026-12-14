// Ruang server: rak OLT / MikroTik / ODF, NOC monitor, ladder kabel, AC, UPS.
import * as THREE from "three";
import type { StationId, ToolId } from "@/lib/fiber-data";
import { makeLabel, shadowed } from "@/lib/three-utils";
import type { StationDef } from "@/lib/splice-lab/world";

export interface NocSnapshot {
  caseTitle: string;
  phase: string;
  measured: boolean;
  repaired: boolean;
  verified: boolean;
  closed: number;
  odp2Bad: boolean;
  ontCBad: boolean;
  mmBad: boolean;
  vlanUp: boolean;
}

export interface NetLinkState {
  lanPc: boolean;
  lanPanel: boolean;
  patchPanel: boolean;
  patchSw: boolean;
  up: boolean;
}

export interface ServerRefs {
  group: THREE.Group;
  stations: StationDef[];
  colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  drawNoc: (s: NocSnapshot) => void;
  setNetLink: (s: NetLinkState) => void;
  setNetToolVisible: (tool: ToolId, vis: boolean) => void;
  updateAmbient: (t: number, dt: number) => void;
}

export function buildServerRoom(): ServerRefs {
  const group = new THREE.Group();

  const steel = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
  const darkBox = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

  // --- lantai + dinding ---
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x1c2536, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(8.2, 0.001, 0.3);
  floor.receiveShadow = true;
  group.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x243447, roughness: 0.9 });
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.4, 0.2), wallMat);
  northWall.position.set(8.2, 1.7, -3.65);
  northWall.receiveShadow = true;
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 8), wallMat);
  eastWall.position.set(11.3, 1.7, 0.3);
  eastWall.receiveShadow = true;
  group.add(northWall, eastWall);
  // ambang kuning sisi selatan (terbuka ke halaman)
  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.02, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xeab308 }),
  );
  sill.position.set(8.2, 0.012, 4.0);
  group.add(sill);
  const roomLabel = makeLabel("Ruang Server", { scale: 0.003 });
  roomLabel.position.set(8.2, 2.9, 0.3);
  group.add(roomLabel);

  // --- rak server ---
  interface BlinkLed {
    mat: THREE.MeshStandardMaterial;
    phase: number;
    speed: number;
  }
  const leds: BlinkLed[] = [];
  function ledDot(parent: THREE.Object3D, x: number, y: number, z: number, color: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: color,
      emissiveIntensity: 1.6,
      roughness: 0.4,
    });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.035), mat);
    d.position.set(x, y, z);
    parent.add(d);
    leds.push({ mat, phase: Math.random() * 6.28, speed: 2 + Math.random() * 5 });
  }

  function rack(x: number, z: number, units: Array<{ label: string; accent: number }>): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    for (const px of [-0.33, 0.33]) {
      for (const pz of [-0.38, 0.38]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 0.06), steel);
        post.position.set(px, 1.05, pz);
        g.add(post);
      }
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.82), steel);
    top.position.y = 2.12;
    g.add(top);
    units.forEach((u, i) => {
      const y = 0.35 + i * 0.21;
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.17, 0.7), faceMat);
      face.position.set(0, y, 0);
      g.add(face);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.03, 0.02),
        new THREE.MeshStandardMaterial({ color: u.accent, roughness: 0.5 }),
      );
      strip.position.set(0, y + 0.055, 0.36);
      g.add(strip);
      ledDot(g, -0.2 + (i % 3) * 0.12, y - 0.02, 0.365, i % 4 === 3 ? 0xf59e0b : 0x22c55e);
      ledDot(g, 0.22, y - 0.02, 0.365, 0x22c55e);
    });
    shadowed(g);
    return g;
  }

  const olt = rack(7.0, -2.9, [
    { label: "PWR", accent: 0xef4444 },
    { label: "CTRL", accent: 0x3b82f6 },
    { label: "PON1-4", accent: 0x22c55e },
    { label: "PON5-8", accent: 0x22c55e },
    { label: "UPLINK", accent: 0xf59e0b },
    { label: "FAN", accent: 0x64748b },
    { label: "—", accent: 0x1e293b },
    { label: "—", accent: 0x1e293b },
  ]);
  const mtk = rack(8.2, -2.9, [
    { label: "CCR", accent: 0x3b82f6 },
    { label: "SW", accent: 0x22c55e },
    { label: "SW", accent: 0x22c55e },
    { label: "SRV", accent: 0xa855f7 },
    { label: "SRV", accent: 0xa855f7 },
    { label: "PATCH", accent: 0xeab308 },
    { label: "—", accent: 0x1e293b },
    { label: "—", accent: 0x1e293b },
  ]);
  const odf = rack(9.4, -2.9, [
    { label: "ODF1", accent: 0xeab308 },
    { label: "ODF2", accent: 0xeab308 },
    { label: "SPL", accent: 0xf59e0b },
    { label: "—", accent: 0x1e293b },
    { label: "—", accent: 0x1e293b },
    { label: "—", accent: 0x1e293b },
    { label: "—", accent: 0x1e293b },
    { label: "—", accent: 0x1e293b },
  ]);
  group.add(olt, mtk, odf);

  const lbOlt = makeLabel("OLT ZTE C320", { scale: 0.0022 });
  lbOlt.position.set(7.0, 2.45, -2.9);
  const lbMtk = makeLabel("MikroTik CCR + Router", { scale: 0.0022 });
  lbMtk.position.set(8.2, 2.45, -2.9);
  const lbOdf = makeLabel("ODF 32-port", { scale: 0.0022 });
  lbOdf.position.set(9.4, 2.45, -2.9);
  group.add(lbOlt, lbMtk, lbOdf);

  // pigtail kuning ODF → ring dinding
  const pigMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(9.15 + i * 0.15, 1.5 - i * 0.12, -2.5),
      new THREE.Vector3(9.5 + i * 0.1, 2.2, -2.2),
      new THREE.Vector3(10.2, 2.5, -2.6 - i * 0.15),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.016, 6), pigMat));
  }
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 16), steel);
    ring.position.set(10.2, 2.5, -2.6 - i * 0.15);
    group.add(ring);
  }

  // ladder kabel overhead
  for (const rz of [-3.1, -2.5]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.05, 0.05), steel);
    rail.position.set(8.2, 2.75, rz);
    group.add(rail);
  }
  for (let i = 0; i < 9; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.65), steel);
    rung.position.set(6.3 + i * 0.475, 2.75, -2.8);
    group.add(rung);
  }
  // kabel di atas ladder
  for (const [cx, col] of [[7.4, 0xfacc15], [8.2, 0x1f2937], [9.0, 0x2563eb]] as Array<[number, number]>) {
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 4.4, 8),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }),
    );
    cable.rotation.z = Math.PI / 2;
    cable.position.set(8.2, 2.82, -2.8 + (cx - 8.2) * 0.3);
    group.add(cable);
  }

  // --- NOC monitor di dinding utara ---
  const nocCanvas = document.createElement("canvas");
  nocCanvas.width = 512;
  nocCanvas.height = 300;
  const nocTex = new THREE.CanvasTexture(nocCanvas);
  nocTex.colorSpace = THREE.SRGBColorSpace;
  const nocFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 0.08), darkBox);
  nocFrame.position.set(8.2, 2.0, -3.5);
  const nocScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.42),
    new THREE.MeshBasicMaterial({ map: nocTex }),
  );
  nocScreen.position.set(8.2, 2.0, -3.45);
  group.add(nocFrame, nocScreen);

  function drawNoc(s: NocSnapshot): void {
    const ctx = nocCanvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#04121f";
    ctx.fillRect(0, 0, 512, 300);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(0, 0, 512, 44);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 22px system-ui";
    ctx.textAlign = "left";
    ctx.fillText("NOC — FiberLab", 16, 31);
    ctx.textAlign = "right";
    ctx.fillText(`Case selesai: ${s.closed}`, 496, 31);
    ctx.textAlign = "left";
    ctx.font = "600 19px system-ui";
    const rows: Array<[string, boolean]> = [
      ["OLT • ODC • ODP-1", true],
      ["ODP-2", !s.odp2Bad],
      ["ONT-A • ONT-B", true],
      ["ONT-C", !s.ontCBad],
      ["ONT-D", true],
      ["KANTOR (MM)", !s.mmBad],
      ["VLAN10 (Staff)", s.vlanUp],
    ];
    rows.forEach(([name, ok], i) => {
      const y = 74 + i * 26;
      ctx.fillStyle = ok ? "#22c55e" : "#ef4444";
      ctx.beginPath();
      ctx.arc(28, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(name, 48, y);
      ctx.textAlign = "right";
      ctx.fillStyle = ok ? "#4ade80" : "#f87171";
      ctx.fillText(ok ? "UP" : "DOWN", 496, y);
      ctx.textAlign = "left";
    });
    ctx.fillStyle = "#0f2742";
    ctx.fillRect(0, 256, 512, 44);
    ctx.fillStyle = "#fcd34d";
    ctx.font = "600 16px system-ui";
    const checks = `${s.measured ? "✓" : "○"} ukur  ${s.repaired ? "✓" : "○"} repair  ${s.verified ? "✓" : "○"} verifikasi`;
    ctx.fillText(`${s.caseTitle} — ${s.phase}`, 16, 283);
    ctx.textAlign = "right";
    ctx.fillText(checks, 496, 283);
    ctx.textAlign = "left";
    nocTex.needsUpdate = true;
  }
  drawNoc({
    caseTitle: "Siaga",
    phase: "—",
    measured: false,
    repaired: false,
    verified: false,
    closed: 0,
    odp2Bad: false,
    ontCBad: false,
    mmBad: false,
    vlanUp: false,
  });

  // --- AC + UPS ---
  const ac = new THREE.Group();
  ac.position.set(10.7, 0, 2.6);
  const acBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.9), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }));
  acBody.position.y = 0.7;
  const fan = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 20),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
  );
  fan.position.set(-0.26, 0.85, 0);
  fan.rotation.y = -Math.PI / 2;
  const fanBlade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.08), steel);
  fanBlade.position.set(-0.27, 0.85, 0);
  ac.add(acBody, fan, fanBlade);
  shadowed(ac);
  group.add(ac);
  const ups = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.5), darkBox);
  ups.position.set(10.7, 0.25, 1.2);
  group.add(ups);
  const upsLedMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x22c55e, emissiveIntensity: 1.8 });
  const upsLed = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), upsLedMat);
  upsLed.position.set(10.39, 0.35, 1.2);
  upsLed.rotation.y = -Math.PI / 2;
  group.add(upsLed);
  leds.push({ mat: upsLedMat, phase: 0, speed: 1.2 });

  // lampu langit-langit server
  const srvLampMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  for (const x of [7.0, 9.4]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.3), srvLampMat);
    lamp.position.set(x, 3.1, 0.3);
    group.add(lamp);
  }
  const srvLight = new THREE.PointLight(0xfff2cc, 10, 9, 1.8);
  srvLight.position.set(8.2, 2.8, 0.3);
  group.add(srvLight);

  // --- meja PC teknisi (dinding barat, selatan pintu) ---
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.7), woodMat);
  deskTop.position.set(5.9, 0.74, 3.0);
  deskTop.castShadow = true;
  group.add(deskTop);
  for (const [lx, lz] of [[5.5, 2.7], [6.3, 2.7], [5.5, 3.3], [6.3, 3.3]] as Array<[number, number]>) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), steel);
    leg.position.set(lx, 0.36, lz);
    group.add(leg);
  }
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), darkBox);
  monStand.position.set(5.72, 0.85, 3.0);
  const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.58), darkBox);
  monFrame.position.set(5.72, 1.14, 3.0);
  monFrame.castShadow = true;
  group.add(monStand, monFrame);
  const pcCanvas = document.createElement("canvas");
  pcCanvas.width = 256;
  pcCanvas.height = 160;
  const pcTex = new THREE.CanvasTexture(pcCanvas);
  pcTex.colorSpace = THREE.SRGBColorSpace;
  function drawPcScreen(up: boolean): void {
    const ctx = pcCanvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = "#22c55e";
    ctx.font = "bold 20px monospace";
    ctx.fillText("PC-TEKNISI", 14, 30);
    ctx.font = "15px monospace";
    ctx.fillStyle = "#93c5fd";
    ctx.fillText("IP 192.168.88.10", 14, 58);
    ctx.fillText("GW 192.168.88.1", 14, 80);
    ctx.fillStyle = up ? "#4ade80" : "#f87171";
    ctx.fillText(up ? "LINK: UP 1 Gbps" : "LINK: DOWN", 14, 110);
    ctx.fillStyle = "#64748b";
    ctx.font = "13px monospace";
    ctx.fillText(up ? "WinBox: terkoneksi" : "colok kabel LAN...", 14, 136);
    pcTex.needsUpdate = true;
  }
  drawPcScreen(false);
  const pcScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.32),
    new THREE.MeshBasicMaterial({ map: pcTex }),
  );
  pcScreen.rotation.y = Math.PI / 2;
  pcScreen.position.set(5.748, 1.14, 3.0);
  group.add(pcScreen);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.45), darkBox);
  kb.position.set(6.05, 0.78, 3.0);
  group.add(kb);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.44), darkBox);
  tower.position.set(5.85, 0.23, 3.45);
  tower.castShadow = true;
  group.add(tower);
  // jack NIC di tepi meja + LED
  const nicJack = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.06), faceMat);
  nicJack.position.set(5.95, 0.76, 2.72);
  group.add(nicJack);
  const nicLedMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x330000, emissiveIntensity: 1.6 });
  const nicLed = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), nicLedMat);
  nicLed.position.set(5.95, 0.82, 2.72);
  nicLed.rotation.y = Math.PI / 2;
  group.add(nicLed);
  // kursi
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 });
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.45), chairMat);
  chairSeat.position.set(6.6, 0.5, 3.0);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.45), chairMat);
  chairBack.position.set(6.85, 0.85, 3.0);
  const chairPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), steel);
  chairPole.position.set(6.6, 0.25, 3.0);
  group.add(chairSeat, chairBack, chairPole);
  const lbPc = makeLabel("PC Teknisi", { scale: 0.0022 });
  lbPc.position.set(5.9, 2.0, 3.0);
  group.add(lbPc);

  // --- rak alat jaringan (dinding barat, utara pintu) ---
  for (const [px, pz] of [[5.35, -0.38], [6.25, -0.38], [5.35, 0.18], [6.25, 0.18]] as Array<[number, number]>) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.05), steel);
    post.position.set(px, 0.85, pz);
    group.add(post);
  }
  for (const sy of [0.45, 0.9, 1.35]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.6), steel);
    shelf.position.set(5.8, sy, -0.1);
    shelf.castShadow = true;
    group.add(shelf);
  }
  // kabel LAN UTP (gulungan biru + konektor)
  const lanCoilG = new THREE.Group();
  lanCoilG.position.set(5.8, 1.56, -0.1);
  const lanCoil = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.045, 10, 22),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 }),
  );
  lanCoil.rotation.y = Math.PI / 2;
  lanCoil.castShadow = true;
  const lanPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.05, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
  );
  lanPlug.position.set(0.1, -0.14, 0);
  lanCoilG.add(lanCoil, lanPlug);
  group.add(lanCoilG);
  // patch cord (2 gulungan: kuning + merah)
  const patchCoilsG = new THREE.Group();
  patchCoilsG.position.set(5.8, 1.06, -0.1);
  for (const [pz, col] of [[-0.16, 0xfacc15], [0.12, 0xdc2626]] as Array<[number, number]>) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.032, 10, 20),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }),
    );
    coil.rotation.y = Math.PI / 2;
    coil.position.z = pz;
    coil.castShadow = true;
    patchCoilsG.add(coil);
  }
  group.add(patchCoilsG);
  // LAN tester + crimper + box RJ45 (hiasan fungsional)
  const testerG = new THREE.Group();
  testerG.position.set(5.68, 0.53, -0.18);
  const testerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.09, 0.13),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 }),
  );
  testerBody.castShadow = true;
  const testerScr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x052e16 }),
  );
  testerScr.rotation.x = -Math.PI / 2;
  testerScr.position.set(0, 0.046, 0);
  testerG.add(testerBody, testerScr);
  group.add(testerG);
  const crimpA = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.2), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  crimpA.position.set(5.95, 0.5, 0.02);
  crimpA.rotation.y = 0.35;
  const crimpB = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.2), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }));
  crimpB.position.set(5.97, 0.5, 0.02);
  crimpB.rotation.y = -0.3;
  const rjBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.07, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }),
  );
  rjBox.position.set(5.8, 0.51, 0.1);
  group.add(crimpA, crimpB, rjBox);
  const lbNet = makeLabel("Rak Alat Jaringan", { scale: 0.0022 });
  lbNet.position.set(5.8, 2.0, -0.1);
  const lbLan = makeLabel("Kabel LAN", { scale: 0.0015 });
  lbLan.position.set(5.8, 1.78, -0.1);
  const lbPatch = makeLabel("Patch cord", { scale: 0.0015 });
  lbPatch.position.set(5.8, 1.24, -0.1);
  const lbTest = makeLabel("LAN tester", { scale: 0.0015 });
  lbTest.position.set(5.8, 0.68, -0.1);
  group.add(lbNet, lbLan, lbPatch, lbTest);

  // --- meja crimping: belajar kabel UTP straight / cross ---
  const crimpTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.6), woodMat);
  crimpTop.position.set(9.6, 0.74, 1.95);
  crimpTop.castShadow = true;
  group.add(crimpTop);
  for (const [lx, lz] of [[9.1, 1.7], [10.1, 1.7], [9.1, 2.2], [10.1, 2.2]] as Array<[number, number]>) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), steel);
    leg.position.set(lx, 0.36, lz);
    group.add(leg);
  }
  const cutMat = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.012, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.9 }),
  );
  cutMat.position.set(9.5, 0.772, 1.95);
  group.add(cutMat);
  // tang crimping: 2 gagang + rahang baja
  const crimpHandleA = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.03, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }),
  );
  crimpHandleA.position.set(9.95, 0.79, 2.05);
  crimpHandleA.rotation.y = 0.4;
  const crimpHandleB = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.03, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }),
  );
  crimpHandleB.position.set(9.99, 0.79, 2.02);
  crimpHandleB.rotation.y = -0.25;
  const crimpJaw = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.1), steel);
  crimpJaw.position.set(9.94, 0.79, 1.88);
  group.add(crimpHandleA, crimpHandleB, crimpJaw);
  // box konektor RJ45 + 3 plug emas
  const rj45Box = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.07, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }),
  );
  rj45Box.position.set(9.25, 0.8, 2.08);
  group.add(rj45Box);
  const plugMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), plugMat);
    plug.position.set(9.2 + i * 0.05, 0.85, 2.08);
    group.add(plug);
  }
  // gulungan UTP biru (bahan kabel)
  const crimpCoil = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.04, 10, 22),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 }),
  );
  crimpCoil.position.set(10.0, 0.9, 1.78);
  crimpCoil.rotation.y = Math.PI / 2;
  crimpCoil.castShadow = true;
  group.add(crimpCoil);
  // alat peraga: 8 stub kabel warna urutan T568B di atas matras
  const stubCols = [0xfdba74, 0xf97316, 0xbbf7d0, 0x3b82f6, 0xbfdbfe, 0x22c55e, 0xe7d8c9, 0x92400e];
  stubCols.forEach((col, i) => {
    const stub = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.015, 0.3),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }),
    );
    stub.position.set(9.24 + i * 0.075, 0.785, 1.9);
    group.add(stub);
  });
  const lbCrimp = makeLabel("Meja Crimping", { scale: 0.0022 });
  lbCrimp.position.set(9.6, 2.0, 1.95);
  group.add(lbCrimp);

  // --- panel patch 12-port (dinding utara, timur ODF) ---
  const panelBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.12), darkBox);
  panelBox.position.set(10.5, 1.5, -3.55);
  panelBox.castShadow = true;
  group.add(panelBox);
  const portDark = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.6 });
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 6; c++) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.03), portDark);
      port.position.set(10.17 + c * 0.132, 1.6 - r * 0.18, -3.49);
      group.add(port);
    }
  }
  const panelLed1Mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x330000, emissiveIntensity: 1.6 });
  const panelLed1 = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), panelLed1Mat);
  panelLed1.position.set(10.17, 1.7, -3.485);
  const panelLinkMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x330000, emissiveIntensity: 1.6 });
  const panelLink = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), panelLinkMat);
  panelLink.position.set(10.78, 1.5, -3.485);
  group.add(panelLed1, panelLink);
  const lbPanel = makeLabel("Panel Patch 12-port", { scale: 0.002 });
  lbPanel.position.set(10.5, 2.0, -3.5);
  group.add(lbPanel);

  // --- port switch ether1-4 di unit SW rak MikroTik ---
  const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.02), darkBox);
  swPlate.position.set(0, 0.56, 0.355);
  mtk.add(swPlate);
  for (let i = 0; i < 4; i++) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), portDark);
    port.position.set(-0.15 + i * 0.1, 0.56, 0.365);
    mtk.add(port);
  }
  const swLedMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x330000, emissiveIntensity: 1.6 });
  const swLed = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), swLedMat);
  swLed.position.set(0.2, 0.62, 0.365);
  mtk.add(swLed);

  // --- kabel terpasang (muncul saat kedua ujung tercolok) ---
  const lanTube = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(5.95, 0.76, 2.72),
        new THREE.Vector3(6.3, 0.06, 2.2),
        new THREE.Vector3(8.5, 0.05, 0.5),
        new THREE.Vector3(10.2, 0.05, -2.4),
        new THREE.Vector3(10.3, 0.5, -3.3),
        new THREE.Vector3(10.17, 1.55, -3.52),
      ]),
      60,
      0.02,
      8,
    ),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 }),
  );
  lanTube.visible = false;
  lanTube.castShadow = true;
  const patchTube = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(10.17, 1.6, -3.47),
        new THREE.Vector3(9.8, 1.2, -3.1),
        new THREE.Vector3(8.8, 0.7, -2.7),
        new THREE.Vector3(8.25, 0.56, -2.53),
      ]),
      40,
      0.018,
      8,
    ),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }),
  );
  patchTube.visible = false;
  patchTube.castShadow = true;
  group.add(lanTube, patchTube);

  let netUp = false;
  function setNetLink(s: NetLinkState): void {
    lanTube.visible = s.lanPc && s.lanPanel;
    patchTube.visible = s.patchPanel && s.patchSw;
    netUp = s.up;
    nicLedMat.emissive.set(s.lanPc ? 0x22c55e : 0x330000);
    panelLed1Mat.emissive.set(s.lanPanel || s.patchPanel ? 0x22c55e : 0x330000);
    panelLinkMat.emissive.set(s.up ? 0x22c55e : 0x330000);
    swLedMat.emissive.set(s.patchSw ? 0x22c55e : 0x330000);
    drawPcScreen(s.up);
  }
  function setNetToolVisible(tool: ToolId, vis: boolean): void {
    if (tool === "lancable") lanCoilG.visible = vis;
    else if (tool === "patchcord") patchCoilsG.visible = vis;
    else if (tool === "lantester") testerG.visible = vis;
  }

  const mkStation = (
    id: StationId,
    x: number,
    z: number,
    r: number,
    cam?: [number, number, number],
    look?: [number, number, number],
  ): StationDef => ({
    id,
    stepNo: 0,
    pos: new THREE.Vector3(x, 0, z),
    r,
    camPos: new THREE.Vector3(...(cam ?? ([x, 1.9, z + 1.6] as [number, number, number]))),
    camLook: new THREE.Vector3(...(look ?? ([x, 1.2, z - 0.8] as [number, number, number]))),
  });

  return {
    group,
    stations: [
      mkStation("oltRack", 7.0, -2.2, 0.95),
      mkStation("mtRack", 8.2, -2.2, 0.95),
      mkStation("odfRack", 9.4, -2.2, 0.95),
      mkStation("netrack", 6.5, -0.1, 1.0, [7.0, 1.7, 0.7], [5.8, 1.0, -0.1]),
      mkStation("pc", 7.1, 3.0, 1.1, [7.5, 1.7, 3.9], [5.8, 0.9, 3.0]),
      mkStation("patchpanel", 10.4, -2.85, 0.8),
      mkStation("crimpDesk", 9.6, 2.75, 1.0, [9.6, 1.8, 3.7], [9.6, 0.85, 1.95]),
    ],
    colliders: [
      { minX: 6.4, maxX: 10.0, minZ: -3.5, maxZ: -2.35 }, // deret rak
      { minX: 10.35, maxX: 11.05, minZ: 2.0, maxZ: 3.1 }, // AC
      { minX: 10.3, maxX: 11.1, minZ: 0.85, maxZ: 1.55 }, // UPS
      { minX: 5.5, maxX: 6.35, minZ: 2.6, maxZ: 3.4 }, // meja PC
      { minX: 5.5, maxX: 6.15, minZ: -0.45, maxZ: 0.25 }, // rak alat jaringan
      { minX: 9.0, maxX: 10.2, minZ: 1.6, maxZ: 2.3 }, // meja crimping
    ],
    drawNoc,
    setNetLink,
    setNetToolVisible,
    updateAmbient: (t: number, dt: number) => {
      for (const l of leds) l.mat.emissiveIntensity = 1.1 + Math.sin(t * l.speed + l.phase) * 0.9;
      fanBlade.rotation.x += dt * 9;
      srvLight.intensity = 10 + Math.sin(t * 6.1) * 0.3;
      panelLinkMat.emissiveIntensity = netUp ? 1.8 + Math.sin(t * 7) * 1.2 : 1.6;
      swLedMat.emissiveIntensity = netUp ? 1.8 + Math.sin(t * 7 + 1) * 1.2 : 1.6;
      nicLedMat.emissiveIntensity = netUp ? 1.8 + Math.sin(t * 7 + 2) * 1.2 : 1.6;
    },
  };
}
