"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  CABLE_LAYERS,
  CABLE_SPECS,
  FIBER_COLORS,
  fiberColorAt,
  tubeLabel,
} from "@/lib/fiber-data";
import {
  createOrbit,
  createTimer,
  disposeObject,
  makeLabel,
  setupStudio,
  shadowed,
  type OrbitHandle,
} from "@/lib/three-utils";

interface Pick {
  object: THREE.Object3D;
  kind: "layer" | "fiber" | "tube";
  layerId?: string;
  fiberNo?: number;
}

interface SelInfo {
  title: string;
  sub: string;
  desc: string;
  chip?: string;
  chipDark?: boolean;
}

const CORE_OPTIONS = [1, 4, 8, 16, 32];

export default function CableScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [cores, setCores] = useState(8);
  const [explode, setExplode] = useState(0);
  const [auto, setAuto] = useState(true);
  const [sel, setSel] = useState<SelInfo | null>(null);
  const [frontView, setFrontView] = useState(false);

  const coresRef = useRef(cores);
  const explodeRef = useRef(explode);
  const autoRef = useRef(auto);
  const frontRef = useRef(frontView);
  const selRef = useRef<(s: SelInfo | null) => void>(() => {});
  useEffect(() => {
    coresRef.current = cores;
    explodeRef.current = explode;
    autoRef.current = auto;
    frontRef.current = frontView;
    selRef.current = setSel;
  }, [cores, explode, auto, frontView]);

  const orbitRef = useRef<OrbitHandle | null>(null);

  useEffect(() => {
    orbitRef.current?.setAuto(auto);
  }, [auto]);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;
    const mount: HTMLDivElement = mountEl;

    const scene = new THREE.Scene();
    setupStudio(scene, 0x0a1220);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    mount.appendChild(renderer.domElement);

    const orbit = createOrbit(camera, renderer.domElement, {
      target: new THREE.Vector3(0, 0.9, 0),
      distance: 9,
      minDistance: 3,
      maxDistance: 22,
      maxPolar: Math.PI * 0.62,
      autoRotate: autoRef.current,
    });
    orbitRef.current = orbit;

    const world = new THREE.Group();
    scene.add(world);

    const LEN = 7;
    let picks: Pick[] = [];
    let parts: {
      jacket: THREE.Group;
      aramid: THREE.Group;
      tubes: THREE.Group;
      fibers: THREE.Group;
      cap: THREE.Group;
    } | null = null;
    let spin = 0;

    function layerInfo(id: string): SelInfo {
      const l = CABLE_LAYERS.find((x) => x.id === id);
      if (!l) return { title: id, sub: "", desc: "" };
      return { title: l.name, sub: l.material, desc: l.desc };
    }

    function fiberInfo(no: number, perTube: number): SelInfo {
      const c = fiberColorAt(no);
      const band = no > 12 ? " + gelang hitam" : "";
      return {
        title: `Core ${no} — ${c.id}${band}`,
        sub: `${tubeLabel(no, perTube)} • ${c.en}`,
        desc: `Serat ke-${no} dengan coating berwarna ${c.id.toLowerCase()} sesuai standar TIA-598. Klik core lain untuk membandingkan warna.`,
        chip: c.hex,
        chipDark: c.textDark,
      };
    }

    function buildCable(nCores: number) {
      while (world.children.length > 0) {
        const c = world.children[0];
        world.remove(c);
        disposeObject(c);
      }
      picks = [];

      const spec = CABLE_SPECS.find((s) => s.cores === nCores) ?? CABLE_SPECS[2];
      const tubeCount = spec.tubes;
      const perTube = spec.coresPerTube;

      const jacket = new THREE.Group();
      const aramid = new THREE.Group();
      const tubes = new THREE.Group();
      const fibers = new THREE.Group();
      const cap = new THREE.Group();
      parts = { jacket, aramid, tubes, fibers, cap };
      world.add(jacket, aramid, tubes, fibers, cap);
      world.position.y = 0.9;

      const R_JACKET = 0.95;
      const R_ARA = 0.78;
      const TUBE_R = tubeCount === 1 ? 0.5 : 0.34;

      // --- jacket: selubung dengan bukaan atas agar isi terlihat ---
      const jacketGeo = new THREE.CylinderGeometry(
        R_JACKET,
        R_JACKET,
        LEN,
        48,
        1,
        true,
        Math.PI * 0.62,
        Math.PI * 1.76,
      );
      const jacketMat = new THREE.MeshStandardMaterial({
        color: 0x151a23,
        roughness: 0.55,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      const jacketMesh = new THREE.Mesh(jacketGeo, jacketMat);
      jacketMesh.rotation.z = Math.PI / 2;
      jacket.add(jacketMesh);
      picks.push({ object: jacketMesh, kind: "layer", layerId: "jacket" });
      // tulisan timbul pada jaket
      const printLabel = makeLabel(`PE ${nCores}C  ●●  2026`, { scale: 0.0028, fg: "#cbd5e1" });
      printLabel.position.set(0, -R_JACKET - 0.18, 0.35);
      jacket.add(printLabel);

      // --- strength member: cincin aramid (serat kuning) ---
      const araMat = new THREE.MeshStandardMaterial({ color: 0xd9a821, roughness: 0.85 });
      const araCount = 26;
      for (let i = 0; i < araCount; i++) {
        const a = (i / araCount) * Math.PI * 2;
        const y = Math.cos(a) * R_ARA;
        const z = Math.sin(a) * R_ARA;
        const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, LEN, 6), araMat);
        strand.rotation.z = Math.PI / 2;
        strand.position.set(0, y, z);
        aramid.add(strand);
        if (i % 4 === 0) picks.push({ object: strand, kind: "layer", layerId: "strength" });
      }
      // FRP rod tengah bila 1 tube kecil? untuk 1 core: 2 rod samping
      if (nCores === 1) {
        const rodMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.5 });
        for (const zz of [-0.55, 0.55]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, LEN, 10), rodMat);
          rod.rotation.z = Math.PI / 2;
          rod.position.set(0, 0, zz);
          aramid.add(rod);
          picks.push({ object: rod, kind: "layer", layerId: "strength" });
        }
      }

      // --- posisi tube pada penampang YZ ---
      const tubeCenters: Array<[number, number]> = [];
      if (tubeCount === 1) tubeCenters.push([0, 0]);
      else if (tubeCount === 2) tubeCenters.push([-0.3, 0], [0.3, 0]);
      else {
        tubeCenters.push([-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]);
      }

      // --- buffer tubes transparan ---
      tubeCenters.forEach(([cy, cz], ti) => {
        const tc = fiberColorAt(ti + 1);
        const tubeMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(TUBE_R, TUBE_R, LEN, 24, 1, true),
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(tc.hex),
            roughness: 0.25,
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        tubeMesh.rotation.z = Math.PI / 2;
        tubeMesh.position.set(0, cy, cz);
        tubes.add(tubeMesh);
        picks.push({ object: tubeMesh, kind: "tube", layerId: "tube" });
      });

      // --- serat helix di dalam tube ---
      let coreNo = 0;
      tubeCenters.forEach(([cy, cz]) => {
        const inTube = Math.min(perTube, nCores - coreNo);
        for (let f = 0; f < inTube; f++) {
          coreNo++;
          const c = fiberColorAt(coreNo);
          const slots = Math.max(inTube, 1);
          const fa = slots === 1 ? 0 : (f / slots) * Math.PI * 2;
          const fr = slots === 1 ? 0 : TUBE_R * 0.5;
          const pts: THREE.Vector3[] = [];
          const turns = 5;
          const segs = 160;
          for (let i = 0; i <= segs; i++) {
            const x = -LEN / 2 + (i / segs) * LEN;
            const a = fa + (i / segs) * turns * Math.PI * 2;
            pts.push(new THREE.Vector3(x, cy + Math.cos(a) * fr, cz + Math.sin(a) * fr));
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          const fm = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 220, 0.05, 8),
            new THREE.MeshStandardMaterial({
              color: new THREE.Color(c.hex),
              roughness: 0.35,
              emissive: new THREE.Color(c.hex),
              emissiveIntensity: 0.55,
            }),
          );
          fibers.add(fm);
          picks.push({ object: fm, kind: "fiber", fiberNo: coreNo });
          // ujung serat menyala di muka depan
          const endY = cy + Math.cos(fa + turns * Math.PI * 2) * fr;
          const endZ = cz + Math.sin(fa + turns * Math.PI * 2) * fr;
          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.075, 10, 10),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(c.hex) }),
          );
          dot.position.set(LEN / 2 + 0.02, endY, endZ);
          cap.add(dot);
          picks.push({ object: dot, kind: "fiber", fiberNo: coreNo });
        }
      });

      // --- cakram penampang depan (canvas: cincin + nomor core) ---
      const capTex = drawCapTexture(nCores, tubeCenters, TUBE_R, perTube, R_JACKET);
      const capDisc = new THREE.Mesh(
        new THREE.CircleGeometry(R_JACKET + 0.02, 64),
        new THREE.MeshBasicMaterial({ map: capTex, transparent: true }),
      );
      capDisc.rotation.y = Math.PI / 2;
      capDisc.position.x = LEN / 2 + 0.001;
      cap.add(capDisc);

      // --- label 3D ---
      const lb1 = makeLabel("Outer jacket (PE)", { scale: 0.0032 });
      lb1.position.set(-2.2, -R_JACKET - 0.5, 0.6);
      const lb2 = makeLabel("Aramid (penahan tarik)", { scale: 0.0032 });
      lb2.position.set(0.4, R_ARA + 0.7, 0.4);
      const lb3 = makeLabel(
        tubeCount === 1 ? "Buffer tube" : `Buffer tube × ${tubeCount}`,
        { scale: 0.0032 },
      );
      lb3.position.set(2.2, -0.4, 0.9);
      world.add(lb1, lb2, lb3);

      shadowed(jacket);
      shadowed(aramid);
      selRef.current(null);
    }

    /** Lukis penampang melintang ke canvas. */
    function drawCapTexture(
      nCores: number,
      tubeCenters: Array<[number, number]>,
      tubeR: number,
      perTube: number,
      rJacket: number,
    ): THREE.CanvasTexture {
      const S = 512;
      const cv = document.createElement("canvas");
      cv.width = S;
      cv.height = S;
      const ctx = cv.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D tidak tersedia");
      const cx = S / 2;
      const cy = S / 2;
      const k = (S / 2 - 8) / (rJacket + 0.05);
      const X = (yz: number) => cx + yz * k;
      const Y = (yy: number) => cy - yy * k;

      // jaket
      ctx.beginPath();
      ctx.arc(cx, cy, (rJacket + 0.02) * k, 0, Math.PI * 2);
      ctx.fillStyle = "#151a23";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#64748b";
      ctx.stroke();
      // aramid
      ctx.fillStyle = "#d9a821";
      const araCount = 26;
      for (let i = 0; i < araCount; i++) {
        const a = (i / araCount) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(X(Math.sin(a) * 0.78), Y(Math.cos(a) * 0.78), 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // tube + core bernomor
      let no = 0;
      tubeCenters.forEach(([ty, tz]) => {
        const inTube = Math.min(perTube, nCores - no);
        ctx.beginPath();
        ctx.arc(X(tz), Y(ty), tubeR * k, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(148,197,255,0.16)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(148,197,255,0.6)";
        ctx.stroke();
        for (let f = 0; f < inTube; f++) {
          no++;
          const c = fiberColorAt(no);
          const slots = Math.max(inTube, 1);
          const fa = slots === 1 ? 0 : (f / slots) * Math.PI * 2;
          const fr = slots === 1 ? 0 : tubeR * 0.5;
          const px = X(tz + Math.sin(fa) * fr);
          const py = Y(ty + Math.cos(fa) * fr);
          ctx.beginPath();
          ctx.arc(px, py, nCores > 16 ? 11 : 14, 0, Math.PI * 2);
          ctx.fillStyle = c.hex;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#0f172a";
          ctx.stroke();
          ctx.fillStyle = c.textDark ? "#0f172a" : "#ffffff";
          ctx.font = `700 ${nCores > 16 ? 11 : 13}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(no), px, py + 1);
        }
      });
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }

    buildCable(coresRef.current);

    // --- klik untuk info ---
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    function onDown(e: PointerEvent) {
      downX = e.clientX;
      downY = e.clientY;
    }
    function onUp(e: PointerEvent) {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        picks.map((p) => p.object),
        false,
      );
      if (hits.length === 0) {
        selRef.current(null);
        return;
      }
      const found = picks.find((p) => p.object === hits[0].object);
      if (!found) {
        selRef.current(null);
        return;
      }
      if (found.kind === "fiber" && found.fiberNo) {
        const spec =
          CABLE_SPECS.find((s) => s.cores === coresRef.current) ?? CABLE_SPECS[2];
        selRef.current(fiberInfo(found.fiberNo, spec.coresPerTube));
      } else if (found.kind === "tube") {
        selRef.current({
          title: "Buffer tube (loose tube)",
          sub: "Tabung PBT berisi gel",
          desc: "Rumah longgar bagi 1–8 serat. Serat bebas melintir di dalam gel sehingga aman saat kabel ditekuk atau suhu berubah.",
        });
      } else if (found.layerId) {
        selRef.current(layerInfo(found.layerId));
      }
    }
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    function resize() {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    let raf = 0;
    let lastCores = coresRef.current;
    const clock = createTimer();
    const frontPos = new THREE.Vector3(LEN / 2 + 7.5, 0.9, 0);
    const sidePos = new THREE.Vector3(-4.5, 4.2, 7.5);

    function animate() {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (coresRef.current !== lastCores) {
        lastCores = coresRef.current;
        buildCable(lastCores);
      }
      spin += dt * 0.12;
      if (parts) {
        const e = explodeRef.current;
        parts.jacket.position.x = e * 2.6;
        parts.aramid.position.x = e * 1.3;
        parts.tubes.position.x = -e * 0.6;
        parts.cap.position.x = -e * 2.2;
        parts.fibers.position.x = -e * 1.2;
        parts.fibers.rotation.x = e > 0.02 ? spin * 0.4 : 0;
      }
      // kamera depan saat mode penampang
      if (frontRef.current) {
        camera.position.lerp(frontPos, 1 - Math.exp(-dt * 3));
        camera.lookAt(0, 0.9, 0);
      } else {
        orbit.update();
      }
      renderer.render(scene, camera);
    }
    // posisi awal kamera
    camera.position.copy(sidePos);
    animate();
    void sidePos;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      orbit.dispose();
      orbitRef.current = null;
      disposeObject(world);
      scene.clear();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  const spec = CABLE_SPECS.find((s) => s.cores === cores) ?? CABLE_SPECS[2];

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="absolute inset-0" />

      {/* panel kiri */}
      <div className="absolute left-3 top-3 w-64 rounded-lg border border-slate-700/80 bg-slate-950/85 p-3 text-slate-100 backdrop-blur">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-sky-300">
          Jumlah core
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {CORE_OPTIONS.map((c) => (
            <button
              key={c}
              onClick={() => setCores(c)}
              className={`rounded-md px-1 py-2 text-sm font-bold transition-colors ${
                cores === c
                  ? "bg-sky-500 text-slate-950"
                  : "bg-slate-800/80 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="mt-2 text-xs leading-relaxed text-slate-300">
          <p className="font-bold text-amber-300">{spec.name}</p>
          <p className="text-slate-400">
            {spec.type} • Ø {spec.diameterMm} mm
          </p>
          <p className="mt-1">{spec.use}</p>
          <p className="mt-1 text-slate-400">
            {spec.tubes} tube × {spec.coresPerTube} core • Jaket: {spec.jacket}
          </p>
        </div>
        <div className="mt-3 border-t border-slate-700/80 pt-2">
          <label className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
            <span>Exploded view</span>
            <span className="text-sky-300">{Math.round(explode * 100)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={explode}
            onChange={(e) => setExplode(Number(e.target.value))}
            className="w-full accent-sky-500"
          />
        </div>
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => setFrontView((v) => !v)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${
              frontView ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-300"
            }`}
          >
            {frontView ? "3D bebas" : "Penampang"}
          </button>
          <button
            onClick={() => setAuto((v) => !v)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${
              auto ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-300"
            }`}
          >
            {auto ? "Rotasi: ON" : "Rotasi: OFF"}
          </button>
        </div>
      </div>

      {/* panel kanan */}
      <div className="absolute right-3 top-3 flex max-h-[calc(100%-1.5rem)] w-72 flex-col overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950/85 p-3 text-slate-100 backdrop-blur">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-sky-300">
          Klik bagian kabel
        </p>
        {sel ? (
          <div className="mb-2">
            <div className="flex items-center gap-2">
              {sel.chip && (
                <span
                  className="inline-block h-5 w-5 rounded-full border border-slate-500"
                  style={{ backgroundColor: sel.chip }}
                />
              )}
              <p className="text-sm font-bold text-amber-300">{sel.title}</p>
            </div>
            <p className="text-xs font-medium text-slate-300">{sel.sub}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{sel.desc}</p>
          </div>
        ) : (
          <p className="mb-2 text-xs leading-relaxed text-slate-400">
            Klik jaket, aramid, tube, atau ujung core bernomor untuk detailnya.
          </p>
        )}
        <div className="border-t border-slate-700/80 pt-2">
          <p className="mb-1 text-xs font-semibold text-slate-300">
            Lapisan serat (dari dalam):
          </p>
          <div className="flex flex-col gap-1">
            {CABLE_LAYERS.slice(0, 3).map((l) => (
              <button
                key={l.id}
                onClick={() => setSel({ title: l.name, sub: l.material, desc: l.desc })}
                className="rounded bg-slate-800/80 px-2 py-1 text-left text-xs text-slate-200 hover:bg-slate-700"
              >
                <span className="font-semibold text-sky-300">{l.name}</span>
                {" — "}
                {l.material}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 overflow-y-auto border-t border-slate-700/80 pt-2">
          <p className="mb-1 text-xs font-semibold text-slate-300">
            Kode warna TIA-598 ({cores} core):
          </p>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: cores }, (_, i) => {
              const c = fiberColorAt(i + 1);
              return (
                <div
                  key={i}
                  className="rounded px-1 py-0.5 text-center text-[11px] font-bold"
                  style={{
                    backgroundColor: c.hex,
                    color: c.textDark ? "#0f172a" : "#ffffff",
                  }}
                  title={`${i + 1}: ${c.id}`}
                >
                  {i + 1}
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Urutan 12 warna: {FIBER_COLORS.map((c) => c.id).join(" • ")}. Core 13+ mengulang
            dengan gelang penanda.
          </p>
        </div>
      </div>
    </div>
  );
}
