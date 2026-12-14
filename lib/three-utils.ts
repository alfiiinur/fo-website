// Utilitas three.js bersama: label sprite, orbit control kustom, dispose aman.
import * as THREE from "three";

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (mesh as THREE.Mesh).material as
      | THREE.Material
      | THREE.Material[]
      | undefined;
    if (Array.isArray(mat)) {
      for (const m of mat) disposeMaterial(m);
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

function disposeMaterial(m: THREE.Material): void {
  const withMaps = m as THREE.Material & Record<string, unknown>;
  for (const key of ["map", "normalMap", "roughnessMap", "bumpMap", "emissiveMap"]) {
    const tex = withMaps[key] as THREE.Texture | undefined;
    if (tex && typeof tex.dispose === "function") tex.dispose();
  }
  m.dispose();
}

/** Sprite label teks yang selalu menghadap kamera. */
export function makeLabel(
  text: string,
  opts: {
    fontPx?: number;
    fg?: string;
    bg?: string;
    pad?: number;
    scale?: number;
  } = {},
): THREE.Sprite {
  const fontPx = opts.fontPx ?? 44;
  const pad = opts.pad ?? 18;
  const fg = opts.fg ?? "#f8fafc";
  const bg = opts.bg ?? "rgba(8,15,30,0.82)";
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia");
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  const h = fontPx + pad * 2;
  cv.width = w;
  cv.height = h;
  const c2 = cv.getContext("2d");
  if (!c2) throw new Error("Canvas 2D tidak tersedia");
  c2.fillStyle = bg;
  const r = 16;
  c2.beginPath();
  c2.roundRect(0, 0, w, h, r);
  c2.fill();
  c2.strokeStyle = "rgba(148,197,255,0.55)";
  c2.lineWidth = 2;
  c2.stroke();
  c2.font = `600 ${fontPx}px system-ui, sans-serif`;
  c2.fillStyle = fg;
  c2.textBaseline = "middle";
  c2.fillText(text, pad, h / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sp = new THREE.Sprite(mat);
  const s = opts.scale ?? 0.0042;
  sp.scale.set(w * s, h * s, 1);
  sp.renderOrder = 50;
  return sp;
}

/** Lingkaran penanda di lantai (ring + disc transparan). */
export function makeFloorMarker(
  radius: number,
  color: number,
): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.82, radius, 40),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.82, 40),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  g.add(ring, disc);
  g.userData.ring = ring;
  return g;
}

// ---------------------------------------------------------------------------
// Orbit control kustom (drag putar, wheel zoom, geser kanan / 2 jari pan).
// Disengaja dibuat sendiri agar tanpa dependensi addons dan mudah di-dispose.
// ---------------------------------------------------------------------------

export interface OrbitHandle {
  update: () => void;
  dispose: () => void;
  setTarget: (x: number, y: number, z: number) => void;
  setAuto: (on: boolean) => void;
}

export function createOrbit(
  camera: THREE.PerspectiveCamera,
  dom: HTMLElement,
  opts: {
    target?: THREE.Vector3;
    distance?: number;
    minDistance?: number;
    maxDistance?: number;
    maxPolar?: number;
    minPolar?: number;
    autoRotate?: boolean;
    autoSpeed?: number;
    theta?: number;
    phi?: number;
  } = {},
): OrbitHandle {
  const target = opts.target?.clone() ?? new THREE.Vector3(0, 1, 0);
  let distance = opts.distance ?? 8;
  const minDistance = opts.minDistance ?? 2.5;
  const maxDistance = opts.maxDistance ?? 22;
  const maxPolar = opts.maxPolar ?? Math.PI * 0.495;
  const minPolar = opts.minPolar ?? 0.08;
  let theta = opts.theta ?? Math.PI * 0.25;
  let phi = opts.phi ?? Math.PI * 0.32;
  let autoRotate = opts.autoRotate ?? false;
  const autoSpeed = opts.autoSpeed ?? 0.25;

  let dragging = false;
  let panning = false;
  let lastX = 0;
  let lastY = 0;
  let pinchD = 0;
  let disposed = false;

  function apply(): void {
    phi = Math.max(minPolar, Math.min(maxPolar, phi));
    distance = Math.max(minDistance, Math.min(maxDistance, distance));
    const sp = Math.sin(phi);
    camera.position.set(
      target.x + distance * sp * Math.sin(theta),
      target.y + distance * Math.cos(phi),
      target.z + distance * sp * Math.cos(theta),
    );
    camera.lookAt(target);
  }

  function onDown(e: PointerEvent): void {
    if (disposed) return;
    dragging = true;
    panning = e.button === 2 || e.shiftKey;
    lastX = e.clientX;
    lastY = e.clientY;
    dom.setPointerCapture?.(e.pointerId);
  }

  function onMove(e: PointerEvent): void {
    if (!dragging || disposed) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (panning) {
      const s = distance * 0.0016;
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
      const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      target.addScaledVector(right, -dx * s);
      target.addScaledVector(up, dy * s);
      target.y = Math.max(0.1, Math.min(6, target.y));
    } else {
      theta -= dx * 0.0052;
      phi -= dy * 0.0052;
    }
    autoRotate = false;
    apply();
  }

  function onUp(e: PointerEvent): void {
    dragging = false;
    panning = false;
    try {
      dom.releasePointerCapture?.(e.pointerId);
    } catch {
      /* abaikan */
    }
  }

  function onWheel(e: WheelEvent): void {
    if (disposed) return;
    e.preventDefault();
    distance *= 1 + Math.sign(e.deltaY) * 0.09;
    apply();
  }

  function onTouchStart(e: TouchEvent): void {
    if (e.touches.length === 2) {
      dragging = false;
      pinchD = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
    }
  }

  function onTouchMove(e: TouchEvent): void {
    if (e.touches.length === 2) {
      e.preventDefault();
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      if (pinchD > 0) distance *= pinchD / Math.max(1, d);
      pinchD = d;
      apply();
    }
  }

  function onCtx(e: Event): void {
    e.preventDefault();
  }

  dom.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("touchstart", onTouchStart, { passive: true });
  dom.addEventListener("touchmove", onTouchMove, { passive: false });
  dom.addEventListener("contextmenu", onCtx);
  apply();

  return {
    update: () => {
      if (disposed) return;
      if (autoRotate) {
        theta += 0.0035 * autoSpeed * 4;
        apply();
      }
    },
    dispose: () => {
      disposed = true;
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("touchstart", onTouchStart);
      dom.removeEventListener("touchmove", onTouchMove);
      dom.removeEventListener("contextmenu", onCtx);
    },
    setTarget: (x, y, z) => {
      target.set(x, y, z);
      apply();
    },
    setAuto: (on: boolean) => {
      autoRotate = on;
    },
  };
}

/** Grid lantai dengan shader-free material + fog senada background. */
export function setupStudio(
  scene: THREE.Scene,
  bg: number,
): { ground: THREE.Mesh; grid: THREE.GridHelper } {
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.Fog(bg, 18, 46);
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(6, 10, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -10;
  key.shadow.camera.right = 10;
  key.shadow.camera.top = 10;
  key.shadow.camera.bottom = -10;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x93c5fd, 0.5);
  fill.position.set(-6, 4, -6);
  scene.add(fill);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(30, 48),
    new THREE.MeshStandardMaterial({ color: 0x111c2e, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(40, 40, 0x2b4a6f, 0x1c3049);
  grid.position.y = 0.01;
  const gm = grid.material as THREE.Material;
  gm.transparent = true;
  gm.opacity = 0.55;
  scene.add(grid);
  return { ground, grid };
}

/** Timer animasi lokal (pengganti THREE.Clock yang deprecated). */
export function createTimer(): { getDelta: () => number; elapsedTime: number } {
  let last = performance.now();
  const timer = {
    elapsedTime: 0,
    getDelta: (): number => {
      const now = performance.now();
      const d = Math.min(Math.max((now - last) / 1000, 0), 0.05);
      last = now;
      timer.elapsedTime += d;
      return d;
    },
  };
  return timer;
}

export function shadowed<T extends THREE.Object3D>(obj: T): T {
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return obj;
}
