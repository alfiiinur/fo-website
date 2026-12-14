"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { TOPOLOGIES, TOPO_NODES, type TopologyId } from "@/lib/fiber-data";
import {
  createOrbit,
  createTimer,
  disposeObject,
  makeLabel,
  makeFloorMarker,
  setupStudio,
  shadowed,
  type OrbitHandle,
} from "@/lib/three-utils";

interface Pulse {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  len: number;
  speed: number;
  offset: number;
}

interface Clickable {
  object: THREE.Object3D;
  nodeId: string;
}

const LINK_COLORS = [0x38bdf8, 0xfbbf24, 0x34d399, 0xf472b6];

export default function TopologyScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [topo, setTopo] = useState<TopologyId>("ftth");
  const [selected, setSelected] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [pulsesOn, setPulsesOn] = useState(true);

  const topoRef = useRef<TopologyId>("ftth");
  const pulsesOnRef = useRef(true);
  const autoRef = useRef(true);
  const selectRef = useRef<(id: string | null) => void>(() => {});
  useEffect(() => {
    topoRef.current = topo;
    pulsesOnRef.current = pulsesOn;
    autoRef.current = auto;
    selectRef.current = setSelected;
  }, [topo, pulsesOn, auto]);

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
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    mount.appendChild(renderer.domElement);

    const orbit = createOrbit(camera, renderer.domElement, {
      target: new THREE.Vector3(0, 1, 0.4),
      distance: 14,
      minDistance: 4,
      maxDistance: 26,
      theta: Math.PI * 0.08,
      phi: Math.PI * 0.3,
      autoRotate: autoRef.current,
    });
    orbitRef.current = orbit;

    const world = new THREE.Group();
    scene.add(world);
    let pulses: Pulse[] = [];
    let clickables: Clickable[] = [];
    let marker: THREE.Group | null = null;
    const clock = createTimer();

    const mat = {
      wall: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.7 }),
      cabinet: new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.6 }),
      cabinetLight: new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5 }),
      pole: new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 }),
      house: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 }),
      houseRoof: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 }),
      ont: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }),
      splitter: new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.35,
        emissive: 0x78350f,
        emissiveIntensity: 0.6,
      }),
      fiber: new THREE.MeshStandardMaterial({ color: 0x0b1526, roughness: 0.6 }),
    };

    function addLabel(parent: THREE.Object3D, text: string, y: number, scale = 0.0042) {
      const sp = makeLabel(text, { scale });
      sp.position.y = y;
      parent.add(sp);
    }

    function register(group: THREE.Object3D, nodeId: string) {
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) clickables.push({ object: o, nodeId });
      });
    }

    function buildCO(x: number, z: number): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 2), mat.wall);
      body.position.y = 0.85;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.25, 2.3), mat.roof);
      roof.position.y = 1.82;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.4, 0.08),
        new THREE.MeshStandardMaterial({
          color: 0x082f49,
          emissive: 0x0ea5e9,
          emissiveIntensity: 1.2,
        }),
      );
      sign.position.set(0, 1.3, 1.02);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x22c55e,
          emissiveIntensity: 2,
        }),
      );
      lamp.position.set(1.1, 1.95, 0.8);
      lamp.name = "blink";
      g.add(body, roof, sign, lamp);
      addLabel(g, "OLT — Sentral", 2.6);
      shadowed(g);
      register(g, "olt");
      return g;
    }

    function buildODC(x: number, z: number): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.7), mat.cabinet);
      cab.position.y = 0.75;
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.2, 0.04),
        mat.cabinetLight,
      );
      door.position.set(0, 0.72, 0.36);
      const spl = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16),
        mat.splitter,
      );
      spl.position.set(0, 1.75, 0);
      spl.name = "splitter";
      g.add(cab, door, spl);
      addLabel(g, "ODC + Splitter 1:4", 2.3);
      shadowed(g);
      register(g, "odc");
      return g;
    }

    function buildODP(x: number, z: number, tag: string): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 10), mat.pole);
      pole.position.y = 1.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.35), mat.cabinetLight);
      box.position.set(0, 2.2, 0.18);
      const spl = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), mat.splitter);
      spl.position.set(0, 2.85, 0.1);
      spl.name = "splitter";
      g.add(pole, box, spl);
      addLabel(g, tag, 3.5, 0.0036);
      shadowed(g);
      register(g, "odp");
      return g;
    }

    function buildHouse(x: number, z: number, tag: string): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.1), mat.house);
      body.position.y = 0.45;
      const roofGeo = new THREE.CylinderGeometry(0.01, 1.02, 0.7, 4, 1);
      const roof = new THREE.Mesh(roofGeo, mat.houseRoof);
      roof.position.y = 1.25;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(0.92, 1, 0.78);
      const ont = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.12), mat.ont);
      ont.position.set(0.35, 0.55, 0.58);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 8),
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x22c55e,
          emissiveIntensity: 2.4,
        }),
      );
      led.position.set(0.35, 0.72, 0.6);
      led.name = "led";
      g.add(body, roof, ont, led);
      addLabel(g, tag, 2.1, 0.0034);
      shadowed(g);
      register(g, "ont");
      return g;
    }

    function buildMetroNode(x: number, z: number, tag: string): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.8), mat.wall);
      cab.position.y = 0.65;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.18, 0.82),
        new THREE.MeshStandardMaterial({
          color: 0x7c3aed,
          emissive: 0x7c3aed,
          emissiveIntensity: 0.9,
        }),
      );
      stripe.position.y = 1.1;
      g.add(cab, stripe);
      addLabel(g, tag, 2.0, 0.0036);
      shadowed(g);
      register(g, "olt");
      return g;
    }

    function addLink(a: THREE.Vector3, b: THREE.Vector3, colorIdx: number, sag = 0.5) {
      const mid = a.clone().lerp(b, 0.5);
      mid.y = Math.min(a.y, b.y) - sag;
      if (mid.y < 0.35) mid.y = 0.35;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.035, 8), mat.fiber);
      world.add(tube);
      const len = curve.getLength();
      const n = Math.max(1, Math.round(len / 3));
      for (let i = 0; i < n; i++) {
        const pm = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 10, 10),
          new THREE.MeshBasicMaterial({ color: LINK_COLORS[colorIdx % LINK_COLORS.length] }),
        );
        world.add(pm);
        pulses.push({
          mesh: pm,
          curve,
          len,
          speed: 2.2 + (colorIdx % 3) * 0.35,
          offset: i / n,
        });
      }
    }

    function topPoint(g: THREE.Group, y: number): THREE.Vector3 {
      return new THREE.Vector3(g.position.x, y, g.position.z);
    }

    function clearWorld() {
      for (const p of pulses) {
        world.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
      pulses = [];
      clickables = [];
      marker = null;
      while (world.children.length > 0) {
        const c = world.children[0];
        world.remove(c);
        disposeObject(c);
      }
    }

    function buildTopology(id: TopologyId) {
      clearWorld();
      if (id === "ftth") {
        const co = buildCO(0, -6);
        const odc = buildODC(0, -1.5);
        const odp1 = buildODP(-3.4, 1.6, "ODP-1 (1:8)");
        const odp2 = buildODP(3.4, 1.6, "ODP-2 (1:8)");
        const h1 = buildHouse(-4.6, 4.6, "ONT-A");
        const h2 = buildHouse(-2.2, 4.9, "ONT-B");
        const h3 = buildHouse(2.2, 4.9, "ONT-C");
        const h4 = buildHouse(4.6, 4.6, "ONT-D");
        world.add(co, odc, odp1, odp2, h1, h2, h3, h4);
        addLink(topPoint(co, 1.6), topPoint(odc, 1.4), 0, 0.2);
        addLink(topPoint(odc, 1.4), topPoint(odp1, 2.5), 1, 0.5);
        addLink(topPoint(odc, 1.4), topPoint(odp2, 2.5), 1, 0.5);
        addLink(topPoint(odp1, 2.4), topPoint(h1, 1.0), 2, 0.7);
        addLink(topPoint(odp1, 2.4), topPoint(h2, 1.0), 2, 0.7);
        addLink(topPoint(odp2, 2.4), topPoint(h3, 1.0), 2, 0.7);
        addLink(topPoint(odp2, 2.4), topPoint(h4, 1.0), 2, 0.7);
      } else if (id === "ptp") {
        const co = buildCO(0, -6);
        world.add(co);
        const spots: Array<[number, number, string]> = [
          [-4.4, 3.4, "Gedung-A"],
          [-1.5, 4.4, "BTS-1"],
          [1.5, 4.4, "Kantor-B"],
          [4.4, 3.4, "Gedung-C"],
        ];
        spots.forEach(([x, z, tag], i) => {
          const h = buildHouse(x, z, tag);
          world.add(h);
          addLink(topPoint(co, 1.6), topPoint(h, 1.0), i, 0.9);
        });
      } else {
        const n1 = buildMetroNode(-3.6, -3.2, "Node-A");
        const n2 = buildMetroNode(3.6, -3.2, "Node-B");
        const n3 = buildMetroNode(3.6, 3.4, "Node-C");
        const n4 = buildMetroNode(-3.6, 3.4, "Node-D");
        const h1 = buildHouse(-5.6, 0.2, "ONT-A");
        const h2 = buildHouse(5.6, 0.2, "ONT-B");
        world.add(n1, n2, n3, n4, h1, h2);
        const ring: Array<[THREE.Group, THREE.Group]> = [
          [n1, n2],
          [n2, n3],
          [n3, n4],
          [n4, n1],
        ];
        ring.forEach(([a, b], i) => {
          addLink(topPoint(a, 1.3), topPoint(b, 1.3), i % 2 === 0 ? 0 : 3, 0.15);
        });
        addLink(topPoint(n4, 1.2), topPoint(h1, 1.0), 2, 0.5);
        addLink(topPoint(n2, 1.2), topPoint(h2, 1.0), 2, 0.5);
      }
      selectRef.current(null);
    }

    buildTopology(topoRef.current);

    // --- interaksi klik ---
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    function pickAt(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const objs = clickables.map((c) => c.object);
      const hits = raycaster.intersectObjects(objs, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const found = clickables.find((c) => c.object === hitObj);
        return { nodeId: found ? found.nodeId : null, point: hits[0].point };
      }
      return { nodeId: null as string | null, point: null as THREE.Vector3 | null };
    }

    function onDown(e: PointerEvent) {
      downX = e.clientX;
      downY = e.clientY;
    }

    function onUp(e: PointerEvent) {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const { nodeId, point } = pickAt(e.clientX, e.clientY);
      selectRef.current(nodeId);
      if (marker) {
        world.remove(marker);
        disposeObject(marker);
        marker = null;
      }
      if (nodeId && point) {
        marker = makeFloorMarker(1.0, 0x38bdf8);
        marker.position.set(point.x, 0, point.z);
        world.add(marker);
      }
    }

    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    // --- resize ---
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

    // --- loop ---
    let raf = 0;
    let lastTopo = topoRef.current;
    const tmpV = new THREE.Vector3();
    let blinkT = 0;

    function animate() {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      if (topoRef.current !== lastTopo) {
        lastTopo = topoRef.current;
        buildTopology(lastTopo);
      }
      orbit.update();
      // denyut splitter + kedip lampu
      blinkT += dt;
      const s = 1 + Math.sin(t * 3) * 0.08;
      world.traverse((o) => {
        if (o.name === "splitter") {
          o.scale.setScalar(s);
          o.rotation.y += dt * 1.4;
        }
        if (o.name === "blink" || o.name === "led") {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
          m.emissiveIntensity = 1.4 + Math.sin(blinkT * 4) * 1.0;
        }
      });
      // pulsa cahaya
      for (const p of pulses) {
        p.mesh.visible = pulsesOnRef.current;
        if (!pulsesOnRef.current) continue;
        const u = (t * (p.speed / p.len) + p.offset) % 1;
        p.curve.getPointAt(u, tmpV);
        p.mesh.position.copy(tmpV);
        const sc = 1 + Math.sin(t * 10 + p.offset * 9) * 0.18;
        p.mesh.scale.setScalar(sc);
      }
      if (marker) {
        const ring = marker.userData.ring as THREE.Mesh;
        ring.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
      }
      renderer.render(scene, camera);
    }
    animate();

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

  const topoInfo = TOPOLOGIES.find((x) => x.id === topo);
  const nodeInfo = TOPO_NODES.find((x) => x.id === selected);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="absolute inset-0" />

      {/* panel kiri: pilihan topologi */}
      <div className="absolute left-3 top-3 w-64 rounded-lg border border-slate-700/80 bg-slate-950/85 p-3 text-slate-100 backdrop-blur">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-sky-300">
          Topologi jaringan
        </p>
        <div className="flex flex-col gap-1.5">
          {TOPOLOGIES.map((x) => (
            <button
              key={x.id}
              onClick={() => {
                setTopo(x.id);
                setSelected(null);
              }}
              className={`rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                topo === x.id
                  ? "bg-sky-500 text-slate-950"
                  : "bg-slate-800/80 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {x.name}
            </button>
          ))}
        </div>
        {topoInfo && (
          <div className="mt-3 border-t border-slate-700/80 pt-2 text-xs leading-relaxed text-slate-300">
            <p>{topoInfo.desc}</p>
            <p className="mt-1.5">
              <span className="font-semibold text-amber-300">{topoInfo.ratio}</span>
              {" — "}
              {topoInfo.pros}
            </p>
          </div>
        )}
        <div className="mt-3 flex gap-2 border-t border-slate-700/80 pt-2">
          <button
            onClick={() => setAuto((v) => !v)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${
              auto ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-300"
            }`}
          >
            {auto ? "Rotasi: ON" : "Rotasi: OFF"}
          </button>
          <button
            onClick={() => setPulsesOn((v) => !v)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${
              pulsesOn ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-300"
            }`}
          >
            {pulsesOn ? "Sinyal: ON" : "Sinyal: OFF"}
          </button>
        </div>
      </div>

      {/* panel kanan: info node */}
      <div className="absolute right-3 top-3 w-72 rounded-lg border border-slate-700/80 bg-slate-950/85 p-3 text-slate-100 backdrop-blur">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-sky-300">
          Klik perangkat 3D
        </p>
        {nodeInfo ? (
          <div>
            <p className="text-lg font-bold text-amber-300">{nodeInfo.name}</p>
            <p className="text-xs font-medium text-slate-300">{nodeInfo.role}</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{nodeInfo.desc}</p>
            {nodeInfo.id === "odp" && (
              <p className="mt-2 rounded bg-slate-800/80 p-2 text-xs text-slate-300">
                Di ODP inilah splicing terjadi — coba mode{" "}
                <span className="font-bold text-amber-300">Lab Splicing</span> untuk praktik.
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-slate-400">
            Klik OLT, ODC, ODP, atau rumah untuk melihat fungsinya. Seret untuk memutar, scroll
            untuk zoom.
          </p>
        )}
        <div className="mt-3 border-t border-slate-700/80 pt-2 text-xs text-slate-400">
          <p className="mb-1 font-semibold text-slate-300">Aliran cahaya (animasi):</p>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded bg-slate-800 px-2 py-0.5">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400" />
              Feeder
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" />
              Distribusi
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />
              Dropcore
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-pink-400" />
              Proteksi
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
