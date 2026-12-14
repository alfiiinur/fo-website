"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ACTIVE_FIBER, FIELD_CASES, OPM_BAD, OPM_GOOD, SPLICE_STEPS, STATION_NAMES, TOOL_NAMES, type StationId, type ToolId } from "@/lib/fiber-data";
import { DAY_NAMES, formatClock, isNightAt, type NpcDef } from "@/lib/npc-data";
import { buildLab, disposeLab, type StationDef, type WorldRefs } from "@/lib/splice-lab/world";
import { buildServerRoom, type ServerRefs } from "@/lib/field/serverRoom";
import { buildField, type FieldRefs, type NpcInfo } from "@/lib/field/fieldWorld";
import { buildDistrict, type DistrictRefs } from "@/lib/field/district";
import { buildTechnician, type TechRig } from "@/lib/splice-lab/technician";
import { createTimer, disposeObject } from "@/lib/three-utils";

type Pov = "third" | "first";

const FIELD_POINTS: ReadonlySet<StationId> = new Set([
  "odc",
  "odp1",
  "odp2",
  "closure",
  "houseA",
  "houseB",
  "houseC",
  "houseD",
]);

/** Rumah yang laporannya bisa diambil jadi case lapangan. */
const HOUSE_CASE: Partial<Record<StationId, number>> = { houseC: 0, houseD: 1 };
/** Warna stiker papan ide office. */
const STICKY_COLORS = ["#fde047", "#f9a8d4", "#86efac", "#93c5fd", "#fdba74"];

/** 8 kabel UTP + urutan standar T568A/B (indeks = pin 1..8). */
const CRIMP_WIRES = [
  { short: "PO", name: "Putih-Oranye", c: "#fdba74", stripe: "#c2410c" },
  { short: "O", name: "Oranye", c: "#f97316", stripe: null },
  { short: "PH", name: "Putih-Hijau", c: "#bbf7d0", stripe: "#15803d" },
  { short: "B", name: "Biru", c: "#3b82f6", stripe: null },
  { short: "PB", name: "Putih-Biru", c: "#bfdbfe", stripe: "#1d4ed8" },
  { short: "H", name: "Hijau", c: "#22c55e", stripe: null },
  { short: "PC", name: "Putih-Coklat", c: "#e7d8c9", stripe: "#92400e" },
  { short: "C", name: "Coklat", c: "#92400e", stripe: null },
];
const T568B = [0, 1, 2, 3, 4, 5, 6, 7];
const T568A = [2, 5, 0, 3, 4, 1, 6, 7];
function shuffledWires(): number[] {
  const arr = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function orderKind(a: number[], b: number[]): "straight" | "cross" | "acak" {
  const eq = (x: number[], y: number[]) => x.length === 8 && y.length === 8 && x.every((v, i) => v === y[i]);
  const aB = eq(a, T568B);
  const bB = eq(b, T568B);
  const aA = eq(a, T568A);
  const bA = eq(b, T568A);
  if ((aB && bB) || (aA && bA)) return "straight";
  if ((aA && bB) || (aB && bA)) return "cross";
  return "acak";
}

interface Hud {
  stepIdx: number;
  doneKey: string;
  prompt: string;
  canAct: boolean;
  pov: Pov;
  locked: boolean;
  working: boolean;
  progress: number;
  complete: boolean;
  held: string;
  muted: boolean;
  isTouch: boolean;
  readout: string;
  readoutOk: boolean;
  caseIdx: number;
  phase: string;
  checks: string;
  closed: number;
  netUp: boolean;
  vlanUp: boolean;
  sitting: boolean;
  night: boolean;
  rain: boolean;
  clock: string;
  talk: null | {
    name: string;
    text: string;
    idx: number;
    total: number;
    action: null | { caseIdx: number; label: string };
  };
}

const SPAWN = new THREE.Vector3(0, 0, 2.2);

interface TermLine {
  text: string;
  cls: "" | "cmd" | "ok" | "err" | "dim";
}

const VLAN_TASKS = [
  "Buat VLAN 10: /interface vlan add name=vlan10-staff vlan-id=10 interface=ether2",
  "Pasang gateway: /ip address add address=192.168.10.1/24 interface=vlan10-staff",
  "Tes ping: /ping 192.168.10.10",
];

const TERM_INTRO: TermLine[] = [
  { text: "MikroTik RouterOS 7 — ether2 (PC via panel patch)", cls: "dim" },
  { text: "Misi: buat VLAN 10 (Staff) + gateway + tes ping.", cls: "" },
  { text: "Ketik 'help' untuk daftar perintah.", cls: "dim" },
];

const TERM_HELP: TermLine[] = [
  { text: "help — bantuan ini", cls: "" },
  { text: "/interface print — daftar interface", cls: "" },
  { text: "/ip address print — daftar IP", cls: "" },
  { text: "/ping <ip> — tes koneksi", cls: "" },
  { text: "clear — bersihkan layar", cls: "" },
  { text: "exit — tutup terminal", cls: "" },
];

export default function SpliceLabScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud>({
    stepIdx: 0,
    doneKey: "00000000",
    prompt: "",
    canAct: false,
    pov: "third",
    locked: false,
    working: false,
    progress: 0,
    complete: false,
    held: "",
    muted: false,
    isTouch: false,
    readout: "",
    readoutOk: true,
    caseIdx: 0,
    phase: "diagnose",
    checks: "000",
    closed: 0,
    netUp: false,
    vlanUp: false,
    sitting: false,
    night: false,
    rain: false,
    clock: formatClock(480),
    talk: null,
  });
  const [term, setTerm] = useState({ lines: [] as TermLine[], step: 0, done: false });
  const [termInput, setTermInput] = useState("");
  const termBoxRef = useRef<HTMLDivElement>(null);
  type DeskApp = null | "terminal" | "notes" | "task";
  type DeskSource = "tech" | "office";
  const [desk, setDesk] = useState({ open: false, app: null as DeskApp, source: "tech" as DeskSource });
  const deskOpenRef = useRef(false);
  const [stickyOpen, setStickyOpen] = useState(false);
  const stickyOpenRef = useRef(false);
  const labRef = useRef<WorldRefs | null>(null);
  const [showCal, setShowCal] = useState(false);
  const showCalRef = useRef(false);
  useEffect(() => {
    showCalRef.current = showCal;
  }, [showCal]);
  interface Task {
    id: number;
    text: string;
    done: boolean;
    when: string;
  }
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem("fiberlab-tasks") : null;
      const arr = raw ? (JSON.parse(raw) as Task[]) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    localStorage.setItem("fiberlab-tasks", JSON.stringify(tasks));
  }, [tasks]);
  const [taskInput, setTaskInput] = useState("");
  const [notes, setNotes] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("fiberlab-notes") ?? "") : "",
  );
  useEffect(() => {
    localStorage.setItem("fiberlab-notes", notes);
  }, [notes]);
  interface Sticky {
    id: number;
    text: string;
    color: string;
  }
  const [stickies, setStickies] = useState<Sticky[]>(() => {
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem("fiberlab-stickies") : null;
      const arr = raw ? (JSON.parse(raw) as Sticky[]) : [];
      return Array.isArray(arr) ? arr.filter((s) => s && typeof s.text === "string") : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    localStorage.setItem("fiberlab-stickies", JSON.stringify(stickies));
  }, [stickies]);
  useEffect(() => {
    labRef.current?.refreshStickyBoard(stickies);
  }, [stickies]);
  const [stickyInput, setStickyInput] = useState("");
  const [stickyColor, setStickyColor] = useState(STICKY_COLORS[0]);
  interface CrimpUi {
    open: boolean;
    mode: "straight" | "cross";
    a: number[];
    b: number[];
    msg: string;
    pass: boolean | null;
    leds: boolean[];
  }
  const [crimp, setCrimp] = useState<CrimpUi>({
    open: false,
    mode: "straight",
    a: shuffledWires(),
    b: shuffledWires(),
    msg: "",
    pass: null,
    leds: [],
  });
  const crimpOpenRef = useRef(false);
  const termRef = useRef(term);
  useEffect(() => {
    termRef.current = term;
  });
  useEffect(() => {
    const box = termBoxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [term.lines, desk.open, desk.app]);
  const [showHelp, setShowHelp] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [wasComplete, setWasComplete] = useState(false);
  // sinkron saat render: tampilkan lagi banner setiap simulasi baru selesai
  if (wasComplete !== hud.complete) {
    setWasComplete(hud.complete);
    if (!hud.complete) setDismissed(false);
  }
  const apiRef = useRef<{
    act: () => void;
    drop: () => void;
    togglePov: () => void;
    reset: () => void;
    toggleMute: () => void;
    fireTool: () => void;
    replaceLine: () => void;
    nextCase: () => void;
    takeCase: (i: number) => void;
    talkAdvance: () => void;
    talkClose: () => void;
    openDesk: (app?: "terminal" | "notes" | "task" | null, source?: "tech" | "office") => void;
    closeDesk: () => void;
    openSticky: () => void;
    closeSticky: () => void;
    openCrimp: () => void;
    closeCrimp: () => void;
    crimpDo: (mode: "straight" | "cross", a: number[], b: number[]) => void;
    sitToggle: () => void;
    unplugNet: (end: "pc" | "panel" | "sw") => void;
    completeVlan: () => void;
    toggleTime: () => void;
    toggleRain: () => void;
    toggleCal: () => void;
  }>({
    act: () => {},
    drop: () => {},
    togglePov: () => {},
    reset: () => {},
    toggleMute: () => {},
    fireTool: () => {},
    replaceLine: () => {},
    nextCase: () => {},
    takeCase: () => {},
    talkAdvance: () => {},
    talkClose: () => {},
    openDesk: () => {},
    closeDesk: () => {},
    openSticky: () => {},
    closeSticky: () => {},
    openCrimp: () => {},
    closeCrimp: () => {},
    crimpDo: () => {},
    sitToggle: () => {},
    unplugNet: () => {},
    completeVlan: () => {},
    toggleTime: () => {},
    toggleRain: () => {},
    toggleCal: () => {},
  });

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;
    const mount: HTMLDivElement = mountEl;

    // ---------------------------------------------------------------- setup
    const isTouch =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || window.matchMedia("(pointer: coarse)").matches);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1220);
    scene.fog = new THREE.Fog(0x0a1220, 24, 70);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    mount.appendChild(renderer.domElement);

    const lab: WorldRefs = buildLab();
    scene.add(lab.group);
    labRef.current = lab;
    try {
      const raw = localStorage.getItem("fiberlab-stickies");
      const arr = raw ? (JSON.parse(raw) as Array<{ text: string; color: string }>) : [];
      if (Array.isArray(arr)) lab.refreshStickyBoard(arr.filter((s) => s && typeof s.text === "string"));
    } catch {
      /* papan kosong */
    }
    const srv: ServerRefs = buildServerRoom();
    scene.add(srv.group);
    srv.setNetToolVisible("lancable", false); // kabel siap hanya setelah crimp lolos tes
    const field: FieldRefs = buildField();
    scene.add(field.group);
    const dist: DistrictRefs = buildDistrict();
    scene.add(dist.group);
    const tech: TechRig = buildTechnician();
    scene.add(tech.group);

    // satu dunia kontinu: lab + server + lapangan
    const allStations: StationDef[] = [...lab.stations, ...srv.stations, ...field.stations, ...dist.stations];
    const allColliders = [
      ...lab.colliders,
      ...srv.colliders,
      ...field.colliders,
      ...dist.colliders,
      { minX: -5.4, maxX: -5.0, minZ: -3.6, maxZ: -0.2 }, // dinding barat lab N
      { minX: -5.4, maxX: -5.0, minZ: 1.4, maxZ: 4.2 }, // dinding barat lab S
      { minX: 5.05, maxX: 5.35, minZ: -3.6, maxZ: 0.4 }, // dinding pintu N
      { minX: 5.05, maxX: 5.35, minZ: 2.0, maxZ: 4.2 }, // dinding pintu S
    ];
    const bounds = { minX: -18.6, maxX: 20.6, minZ: -20, maxZ: 63.6 };

    // ---------------------------------------------------------------- state
    const player = {
      pos: SPAWN.clone(),
      yaw: 0,
      pitch: -0.08,
      pov: "third" as Pov,
    };
    const keys = new Set<string>();
    const joy = { x: 0, y: 0 };
    let stepIdx = 0;
    let done: boolean[] = new Array(8).fill(false);
    let hasCable = false;
    let heldTool: ToolId | null = null;
    let working: { station: StationDef; elapsed: number; dur: number } | null = null;
    let complete = false;
    let locked = false;
    let muted = false;
    let readout = "";
    let readoutOk = true;
    let vflFxUntil = 0;
    const isOptional = (t: ToolId | null) => t === "vfl" || t === "opm";
    // --- state case lapangan ---
    let caseIdx = 0;
    let phase: "diagnose" | "verify" | "done" = "diagnose";
    let ckMeasured = false;
    let ckRepaired = false;
    let ckVerified = false;
    let closedCount = 0;
    let repairKind: null | "splice" | "replace" = null;
    let breakRevealUntil = 0;
    let leakUntil = 0;
    let closureGlowUntil = 0;
    let prevBreak = false;
    let prevLeak = false;
    let prevClosureGlow = false;
    // --- jam game: 1 detik nyata = 1 menit game, mulai Senin Hari 1 08:00 ---
    let gameMin = 480;
    // --- case yang sudah selesai per indeks ---
    let solved: boolean[] = [false, false, false];
    // --- dialog warga ---
    interface TalkState {
      def: NpcDef;
      lines: string[];
      idx: number;
    }
    let talk: TalkState | null = null;
    // --- stasiun PC yang sedang dibuka (tech: "pc", office: "officePc") ---
    let deskStation: StationId = "pc";
    // --- state jaringan (PC ↔ panel patch ↔ switch) ---
    let lanPc = false;
    let lanPanel = false;
    let patchPanelEnd = false;
    let patchSw = false;
    let netUp = false;
    let vlanUp = false;
    let netCycle = -1;
    // --- pelajaran crimping: susun warna → crimp → tes tester → kabel siap ---
    let crimpDone = false;
    let crimpPass = false;
    let crimpModeS: "straight" | "cross" = "straight";
    let crimpA: number[] = [...T568B];
    let crimpB: number[] = [...T568B];
    const isNet = (t: ToolId | null) => t === "lancable" || t === "patchcord" || t === "lantester";

    function redrawNoc(): void {
      const fc = FIELD_CASES[caseIdx];
      srv.drawNoc({
        caseTitle: `Case ${caseIdx + 1}: ${fc.title}`,
        phase: phase === "done" ? "SELESAI" : phase === "verify" ? "VERIFIKASI" : "DIAGNOSIS",
        measured: ckMeasured,
        repaired: ckRepaired,
        verified: ckVerified,
        closed: closedCount,
        odp2Bad: caseIdx === 1 && !ckRepaired,
        ontCBad: caseIdx === 0 && !ckRepaired,
        mmBad: caseIdx === 2 && !ckRepaired,
        vlanUp,
      });
    }

    function applyNet(): void {
      const up = lanPc && lanPanel && patchPanelEnd && patchSw;
      const changed = up !== netUp;
      netUp = up;
      srv.setNetLink({ lanPc, lanPanel, patchPanel: patchPanelEnd, patchSw, up: netUp });
      if (changed) {
        if (up) {
          sfx.step();
          say("Link UP 1 Gbps ✓ PC ↔ switch. E di PC: buka desktop.", true);
        } else {
          say("Link DOWN — rantai PC → panel patch → switch belum lengkap.", false);
        }
      }
    }
    field.setCaseVisual(FIELD_CASES[0].id, false);
    redrawNoc();
    let dragging = false;
    let lastLX = 0;
    let lastLY = 0;
    let charRot = 0;
    let arcSoundOn = false;

    lab.setStationState(0, done);

    // ---------------------------------------------------------------- audio
    let actx: AudioContext | null = null;
    function ac(): AudioContext | null {
      try {
        if (!actx) {
          const AC = window.AudioContext;
          if (!AC) return null;
          actx = new AC();
        }
        if (actx.state === "suspended") void actx.resume();
        return actx;
      } catch {
        return null;
      }
    }
    function beep(freq: number, durS: number, type: OscillatorType = "sine", gain = 0.12, when = 0) {
      if (muted) return;
      const ctx = ac();
      if (!ctx) return;
      try {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(gain, ctx.currentTime + when);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + durS);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + when);
        o.stop(ctx.currentTime + when + durS + 0.02);
      } catch {
        /* abaikan */
      }
    }
    let arcOsc: OscillatorNode | null = null;
    let arcGain: GainNode | null = null;
    function arcSound(on: boolean) {
      if (on === arcSoundOn) return;
      arcSoundOn = on;
      try {
        if (on && !muted) {
          const ctx = ac();
          if (!ctx) return;
          arcOsc = ctx.createOscillator();
          arcGain = ctx.createGain();
          arcOsc.type = "sawtooth";
          arcOsc.frequency.value = 90;
          arcGain.gain.value = 0.05;
          arcOsc.connect(arcGain).connect(ctx.destination);
          arcOsc.start();
        } else if (arcOsc) {
          arcOsc.stop();
          arcOsc.disconnect();
          arcGain?.disconnect();
          arcOsc = null;
          arcGain = null;
        }
      } catch {
        /* abaikan */
      }
    }
    const sfx = {
      pickup: () => beep(720, 0.12, "sine", 0.14),
      error: () => beep(160, 0.22, "square", 0.08),
      step: () => {
        beep(523, 0.12, "sine", 0.12);
        beep(784, 0.18, "sine", 0.12, 0.12);
      },
      win: () => {
        beep(523, 0.14, "sine", 0.14);
        beep(659, 0.14, "sine", 0.14, 0.13);
        beep(784, 0.14, "sine", 0.14, 0.26);
        beep(1046, 0.3, "sine", 0.14, 0.39);
      },
    };

    // ------------------------------------------------- held props (tangan)
    function clearHand(hand: THREE.Object3D) {
      while (hand.children.length > 0) {
        const c = hand.children[0];
        hand.remove(c);
        disposeObject(c);
      }
      // kembalikan telapak tangan (bola pertama)
      const palm = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.7 }),
      );
      hand.add(palm);
    }
    function refreshHands() {
      clearHand(tech.handL);
      clearHand(tech.handR);
      if (hasCable && !complete) {
        const prop = lab.buildHeldProp("kabel");
        prop.position.y = -0.06;
        tech.handL.add(prop);
      }
      if (heldTool) {
        const prop = lab.buildHeldProp(heldTool);
        prop.position.y = -0.06;
        tech.handR.add(prop);
      }
    }

    // ---------------------------------------------------------------- aksi
    function hasItem(t: ToolId): boolean {
      return t === "kabel" ? hasCable : heldTool === t;
    }
    // VFL/OPM satu set fisik: kereta lab + kotak lapangan dua-duanya dispenser
    function hideOptionalEverywhere(tool: ToolId): void {
      lab.setToolVisible(tool, false);
      field.setToolboxVisible(tool, false);
    }
    function showOptionalNearest(tool: ToolId): void {
      const cartPos = allStations.find((s) => s.id === "cart")?.pos;
      const tbPos = allStations.find((s) => s.id === "toolbox")?.pos;
      const dCart = cartPos ? player.pos.distanceTo(cartPos) : 0;
      const dTb = tbPos ? player.pos.distanceTo(tbPos) : Infinity;
      if (dCart <= dTb) lab.setToolVisible(tool, true);
      else field.setToolboxVisible(tool, true);
    }

    function nearestStation(): StationDef | null {
      let best: StationDef | null = null;
      let bestD = Infinity;
      for (const s of allStations) {
        const dx = player.pos.x - s.pos.x;
        const dz = player.pos.z - s.pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= s.r && d < bestD) {
          best = s;
          bestD = d;
        }
      }
      return best;
    }

    function nearestNpc(): NpcInfo | null {
      let best: NpcInfo | null = null;
      let bestD = 1.7;
      const all = [...field.getNpcs(), ...dist.getNpcs()];
      for (const n of all) {
        const dx = player.pos.x - n.pos.x;
        const dz = player.pos.z - n.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < bestD) {
          best = n;
          bestD = d;
        }
      }
      return best;
    }

    function talkLines(def: NpcDef): string[] {
      const out = [...def.lines];
      if (def.caseIdx !== undefined) {
        if (solved[def.caseIdx]) out.push(...(def.solved ?? []));
        else out.push(...(def.complaint ?? []));
      }
      return out;
    }
    function openTalk(n: NpcInfo): void {
      talk = { def: n.def, lines: talkLines(n.def), idx: 0 };
      beep(660, 0.09, "sine", 0.09);
    }
    function talkAction(): null | { caseIdx: number; label: string } {
      if (!talk) return null;
      const ci = talk.def.caseIdx;
      if (ci === undefined || solved[ci] || talk.idx < talk.lines.length - 1) return null;
      return { caseIdx: ci, label: `Ambil case: ${FIELD_CASES[ci].title}` };
    }
    function doTalkAdvance(): void {
      if (!talk) return;
      if (talk.idx < talk.lines.length - 1) {
        talk.idx++;
        beep(660, 0.07, "sine", 0.07);
      } else {
        const a = talkAction();
        if (a) takeCase(a.caseIdx);
        else {
          talk = null;
          beep(440, 0.07, "sine", 0.07);
        }
      }
    }
    function doTalkClose(): void {
      talk = null;
    }

    const RACK_INFO: Partial<Record<StationId, string>> = {
      oltRack:
        "OLT ZTE C320 — jantung FTTH: 4 PON UP, 58 ONT online, uplink 10G. OLT bicara ke ONT pelanggan lewat splitter pasif.",
      mtRack:
        "MikroTik CCR2004 — router + switch: CPU 23%, trafik 3,2 Gbps. VLAN 10 dibuat di sini lewat terminal PC (ether2).",
      odfRack:
        "ODF 32-port — terminasi fiber: Core 1 (biru) → ODP-1 patch OK, −17,9 dBm. Pigtail kuning wajib rapi di ring.",
      pingpong: "Tenis meja: net 15,25 cm • bola Ø 40 mm • pantulan standar ITTF.",
      dingdong: "Mesin dingdong: layar CRT • joystick + tombol • koin Rp1.000.",
      gym: "Area gym: 2 treadmill • bench press 40 kg • dumbbell 2/4/6 kg.",
      stall: "Kaki lima warga: sate • gorengan • bakso — buka sampai malam.",
    };

    function netPrompt(id: StationId): { text: string; act: boolean } {
      if (id === "pc") {
        if (heldTool === "lancable") {
          return lanPc
            ? { text: "Tekan E — Cabut kabel LAN dari PC", act: true }
            : { text: "Tekan E — Colok kabel LAN ke PC", act: true };
        }
        if (heldTool !== null) return { text: "Hanya kabel LAN (biru) yang dicolok ke PC", act: false };
        if (netUp) return { text: "Tekan E — Buka PC (terminal) • X: duduk", act: true };
        if (lanPc) return { text: "Tekan E — Cabut kabel LAN dari PC • X: duduk", act: true };
        if (!crimpPass)
          return { text: "PC Teknisi • crimp kabel LAN di meja crimping dulu • X: duduk", act: false };
        return { text: "PC Teknisi • ambil kabel LAN di rak alat • X: duduk", act: false };
      }
      if (heldTool === "lancable") {
        return lanPanel
          ? { text: "Tekan E — Cabut kabel LAN dari panel", act: true }
          : { text: "Tekan E — Colok kabel LAN ke port 1", act: true };
      }
      if (heldTool === "patchcord") {
        return patchPanelEnd
          ? { text: "Tekan E — Cabut patch cord dari panel", act: true }
          : { text: "Tekan E — Colok patch cord ke port 1", act: true };
      }
      if (heldTool !== null) return { text: "Di panel: kabel LAN / patch cord", act: false };
      if (patchPanelEnd) return { text: "Tekan E — Cabut patch cord dari panel", act: true };
      if (lanPanel) return { text: "Tekan E — Cabut kabel LAN dari panel", act: true };
      return { text: "Panel Patch • port 1 kosong", act: false };
    }

    function dispenseOptional(): void {
      if (heldTool === null) {
        heldTool = "vfl";
        hideOptionalEverywhere("vfl");
        refreshHands();
        sfx.pickup();
      } else if (heldTool === "vfl") {
        heldTool = "opm";
        showOptionalNearest("vfl");
        hideOptionalEverywhere("opm");
        refreshHands();
        sfx.pickup();
      } else if (heldTool === "opm") {
        heldTool = null;
        showOptionalNearest("opm");
        refreshHands();
        beep(330, 0.1, "sine", 0.1);
      } else {
        sfx.error();
      }
    }

    // ------------------------------------------------- alat jaringan (UTP)
    const NET_ORDER: ToolId[] = ["lancable", "patchcord", "lantester"];
    function netAvailable(t: ToolId): boolean {
      if (t === "lancable") return crimpPass && !lanPc && !lanPanel;
      if (t === "patchcord") return !patchPanelEnd && !patchSw;
      return true;
    }
    /** Kembalikan alat jaringan ke rak (lepas semua ujungnya). */
    function shelveNet(t: ToolId): void {
      if (t === "lancable") {
        lanPc = false;
        lanPanel = false;
      } else if (t === "patchcord") {
        patchPanelEnd = false;
        patchSw = false;
      }
      srv.setNetToolVisible(t, true);
      applyNet();
    }
    function dispenseNet(): void {
      if (heldTool !== null && !isNet(heldTool)) {
        sfx.error();
        return;
      }
      if (isNet(heldTool)) {
        shelveNet(heldTool as ToolId);
        heldTool = null;
      }
      for (let i = 1; i <= NET_ORDER.length; i++) {
        const t = NET_ORDER[(netCycle + i) % NET_ORDER.length];
        if (netAvailable(t)) {
          netCycle = NET_ORDER.indexOf(t);
          heldTool = t;
          srv.setNetToolVisible(t, false);
          refreshHands();
          sfx.pickup();
          if (t === "lantester") say("LAN tester: cek wiremap pin 1–8. Tekan F di dekat PC / panel / switch / meja crimping.", true);
          applyNet();
          return;
        }
      }
      refreshHands();
      say(
        crimpPass
          ? "Rak kosong — semua alat sedang terpasang."
          : "Kabel LAN belum ada — crimp dulu di meja crimping (susun warna → Crimp → tes F).",
        true,
      );
    }
    let netPending: (() => void) | null = null;
    let workLabel = "";
    // --- duduk di kursi PC ---
    let sitting = false;
    let sitYaw = 0;
    const sitFrom = new THREE.Vector3();
    interface SitSpot {
      id: StationId;
      pos: THREE.Vector3;
      yaw: number;
      cam: [number, number, number];
      look: [number, number, number];
    }
    const SIT_SPOTS: SitSpot[] = [
      { id: "pc", pos: new THREE.Vector3(6.6, 0, 3.0), yaw: -Math.PI / 2, cam: [7.6, 1.6, 3.9], look: [5.8, 0.95, 3.0] },
      { id: "sofa", pos: new THREE.Vector3(-14.9, 0, 35.5), yaw: Math.PI / 2, cam: [-15.5, 1.6, 35.5], look: [-12, 1.1, 35.5] },
      { id: "beanbag", pos: new THREE.Vector3(-8.3, 0, -2.3), yaw: 0, cam: [-7.2, 1.7, -1.5], look: [-8.6, 0.5, -2.6] },
      { id: "sofaLab", pos: new THREE.Vector3(-10.0, 0, -0.25), yaw: Math.PI, cam: [-8.9, 1.7, -0.7], look: [-10.6, 0.9, 0.9] },
      { id: "officePc", pos: new THREE.Vector3(-8.3, 0, 3.35), yaw: 0, cam: [-7.3, 1.7, 3.95], look: [-8.3, 1.0, 2.65] },
    ];
    let sitSpot: SitSpot = SIT_SPOTS[0];
    /** Colok/cabut berjalan sebagai fase kerja makro (kamera dekat). */
    function startNetWork(st: StationDef, label: string, fn: () => void): void {
      netPending = fn;
      workLabel = label;
      working = { station: st, elapsed: 0, dur: 1.2 };
      lab.setWork(null, 0);
      lab.setLabelsVisible(false);
      beep(440, 0.1, "sine", 0.1);
    }
    /** Colok/cabut di PC, panel patch, switch. true = ditangani. */
    function netAct(station: StationDef): boolean {
      if (station.id === "pc") {
        if (heldTool === "lancable") {
          if (lanPc) {
            startNetWork(station, "Mencabut kabel LAN…", () => {
              lanPc = false;
              refreshHands();
              beep(330, 0.1, "sine", 0.1);
              say("Kabel LAN dicabut dari PC.", true);
              applyNet();
            });
            return true;
          }
          startNetWork(station, "Mencolok kabel LAN…", () => {
            lanPc = true;
            if (lanPanel) heldTool = null;
            refreshHands();
            sfx.pickup();
            say(
              lanPanel
                ? "Kabel LAN terpasang penuh: PC ↔ panel patch ✓"
                : "Ujung 1 tercolok ke PC. Bawa ujung 2 ke panel patch.",
              true,
            );
            applyNet();
          });
          return true;
        }
        if (heldTool !== null) {
          say("Hanya kabel LAN (biru) yang dicolok ke PC.", false);
          return true;
        }
        if (netUp) {
          apiRef.current.openDesk("terminal");
          return true;
        }
        if (lanPc) {
          startNetWork(station, "Mencabut kabel LAN…", () => {
            lanPc = false;
            heldTool = "lancable";
            refreshHands();
            beep(330, 0.1, "sine", 0.1);
            say("Kabel LAN dicabut dari PC.", true);
            applyNet();
          });
          return true;
        }
        say(
          crimpPass
            ? "Ambil kabel LAN di rak alat (barat), colok ke PC lalu ke panel patch."
            : "Kabel LAN belum ada — crimp di meja crimping dulu (susun warna → Crimp → tes F).",
          true,
        );
        return true;
      }
      if (station.id === "patchpanel") {
        if (heldTool === "lancable" || heldTool === "patchcord") {
          const isLan = heldTool === "lancable";
          const endHere = isLan ? lanPanel : patchPanelEnd;
          if (endHere) {
            startNetWork(station, "Mencabut dari panel…", () => {
              if (isLan) lanPanel = false;
              else patchPanelEnd = false;
              refreshHands();
              beep(330, 0.1, "sine", 0.1);
              say(isLan ? "Kabel LAN dicabut dari panel." : "Patch cord dicabut dari panel.", true);
              applyNet();
            });
            return true;
          }
          startNetWork(station, "Mencolok ke panel…", () => {
            if (isLan) {
              lanPanel = true;
              if (lanPc) heldTool = null;
            } else {
              patchPanelEnd = true;
              if (patchSw) heldTool = null;
            }
            refreshHands();
            sfx.pickup();
            say(
              isLan
                ? lanPc
                  ? "Kabel LAN terpasang penuh: PC ↔ panel patch ✓"
                  : "Ujung LAN tercolok ke port 1 panel. Ujung lain → PC."
                : patchSw
                  ? "Patch cord terpasang penuh: panel ↔ switch (ether2) ✓"
                  : "Patch cord tercolok ke panel. Ujung lain → switch (ether2).",
              true,
            );
            applyNet();
          });
          return true;
        }
        if (heldTool !== null) {
          say("Di panel: colok kabel LAN atau patch cord.", false);
          return true;
        }
        // cabut: patch cord dulu (urutan aman), baru kabel LAN
        if (patchPanelEnd) {
          startNetWork(station, "Mencabut dari panel…", () => {
            patchPanelEnd = false;
            heldTool = "patchcord";
            refreshHands();
            say("Patch cord dicabut dari panel.", true);
            applyNet();
          });
          return true;
        }
        if (lanPanel) {
          startNetWork(station, "Mencabut dari panel…", () => {
            lanPanel = false;
            heldTool = "lancable";
            refreshHands();
            say("Kabel LAN dicabut dari panel.", true);
            applyNet();
          });
          return true;
        }
        say("Panel patch port 1: terima kabel LAN (dari PC) & patch cord (ke switch).", true);
        return true;
      }
      if (station.id === "mtRack") {
        if (heldTool === "patchcord") {
          if (patchSw) {
            startNetWork(station, "Mencabut dari switch…", () => {
              patchSw = false;
              refreshHands();
              beep(330, 0.1, "sine", 0.1);
              say("Patch cord dicabut dari switch.", true);
              applyNet();
            });
            return true;
          }
          startNetWork(station, "Mencolok ke switch…", () => {
            patchSw = true;
            if (patchPanelEnd) heldTool = null;
            refreshHands();
            sfx.pickup();
            say(
              patchPanelEnd
                ? "Patch cord terpasang penuh: panel ↔ switch (ether2) ✓"
                : "Patch cord tercolok ke ether2. Ujung lain → panel patch.",
              true,
            );
            applyNet();
          });
          return true;
        }
        if (heldTool === "lancable") {
          say("Kabel LAN ke panel patch, bukan ke switch. Pakai patch cord di sini.", false);
          return true;
        }
        if (heldTool === null && patchSw) {
          startNetWork(station, "Mencabut dari switch…", () => {
            patchSw = false;
            heldTool = "patchcord";
            refreshHands();
            say("Patch cord dicabut dari switch.", true);
            applyNet();
          });
          return true;
        }
        return false;
      }
      return false;
    }
    // ------------------------------------------------- meja crimping
    function crimpPrompt(): string {
      if (!crimpDone) return "Tekan E — Susun warna & crimp kabel LAN";
      if (!crimpPass) {
        return heldTool === "lantester"
          ? "Tekan E/F — Tes kabel dengan LAN tester"
          : "Kabel belum lolos tes • E: perbaiki • ambil tester di rak lalu F";
      }
      return heldTool === null
        ? "Tekan E — Ambil kabel LAN hasil crimp"
        : "Kabel LAN siap — colok: PC → panel patch → switch";
    }
    function crimpAct(): void {
      if (!crimpDone) {
        say("Susun 8 warna tiap ujung (pin 1–8) sesuai target, lalu Crimp.", true);
        apiRef.current.openCrimp();
        return;
      }
      if (!crimpPass) {
        if (heldTool === "lantester") {
          runCrimpTest();
          return;
        }
        apiRef.current.openCrimp();
        return;
      }
      if (heldTool === null) {
        heldTool = "lancable";
        srv.setNetToolVisible("lancable", false);
        refreshHands();
        sfx.pickup();
        say("Kabel LAN hasil crimping diambil. Colok: PC → panel patch.", true);
        applyNet();
        return;
      }
      say("Kabel sudah jadi — simpan dulu alat di tangan (Q).", false);
    }
    /** Crimp dari panel: selalu butuh fase kerja (fisik), hasil dinilai saat tes. */
    function crimpApiDo(mode: "straight" | "cross", a: number[], b: number[]): void {
      if (working || a.length !== 8 || b.length !== 8) return;
      const st = nearestStation();
      if (!st || st.id !== "crimpDesk") return;
      startNetWork(st, "Mencrimp konektor RJ45…", () => {
        crimpDone = true;
        crimpPass = false;
        crimpModeS = mode;
        crimpA = [...a];
        crimpB = [...b];
        setCrimp((c) => ({
          ...c,
          msg: "Selesai di-crimp. Tes dengan LAN tester: pegang tester lalu tekan F.",
          pass: null,
          leds: [],
        }));
        apiRef.current.closeCrimp();
        say("Kabel selesai di-crimp. Ambil LAN tester di rak, pegang, tekan F di meja ini.", true);
      });
    }
    /** Tes kabel hasil crimp dengan LAN tester (F / E sambil pegang tester). */
    function runCrimpTest(): void {
      if (!crimpDone) {
        say("Crimp dulu kabelnya (E: susun warna → Crimp).", false);
        return;
      }
      const kind = orderKind(crimpA, crimpB);
      const pass = kind === crimpModeS;
      const modeName = crimpModeS === "straight" ? "straight-through" : "crossover";
      let msg: string;
      let leds: boolean[];
      if (pass) {
        leds = new Array(8).fill(true);
        msg =
          kind === "straight"
            ? "LULUS — straight-through ✓ (PC → switch). Ambil kabelnya (E)."
            : "LULUS — crossover ✓ (pin 1↔3 & 2↔6 silang). Ambil kabelnya (E).";
      } else {
        const expA = crimpModeS === "straight" ? T568B : T568A;
        const expB = crimpModeS === "straight" ? T568B : T568B;
        leds = crimpA.map((v, i) => v === expA[i] && crimpB[i] === expB[i]);
        const bad = leds.findIndex((ok) => !ok);
        const endName = crimpA[bad] !== expA[bad] ? "A" : "B";
        const got = CRIMP_WIRES[endName === "A" ? crimpA[bad] : crimpB[bad]].name;
        const want = CRIMP_WIRES[endName === "A" ? expA[bad] : expB[bad]].name;
        const made = kind === "acak" ? "acak" : kind === "straight" ? "straight-through" : "crossover";
        msg =
          `GAGAL — ini kabel ${made}, target ${modeName}. ` +
          `Pin ${bad + 1} ujung ${endName}: ${got} → harusnya ${want}. E: perbaiki, Crimp, tes lagi.`;
      }
      crimpPass = pass;
      const wiremap = leds.map((ok, i) => `${i + 1}${ok ? "✓" : "✗"}`).join(" ");
      setCrimp((c) => ({ ...c, msg, pass, leds: [...leds] }));
      if (pass) {
        sfx.step();
        say(`Tester: ${wiremap} — ${msg}`, true);
      } else {
        sfx.error();
        say(`Tester: ${wiremap} — ${msg}`, false);
      }
    }

    /** Cabut via tombol terminal (tangan harus kosong). */
    function unplugNet(end: "pc" | "panel" | "sw"): void {
      if (working || heldTool !== null) return;
      if (end === "pc" && lanPc) {
        lanPc = false;
        heldTool = "lancable";
      } else if (end === "panel") {
        if (patchPanelEnd) {
          patchPanelEnd = false;
          heldTool = "patchcord";
        } else if (lanPanel) {
          lanPanel = false;
          heldTool = "lancable";
        } else {
          return;
        }
      } else if (end === "sw" && patchSw) {
        patchSw = false;
        heldTool = "patchcord";
      } else {
        return;
      }
      refreshHands();
      applyNet();
      say("Kabel dicabut.", true);
    }
    function completeVlan(): void {
      if (vlanUp) return;
      vlanUp = true;
      redrawNoc();
      sfx.win();
      say("VLAN 10 (Staff) UP — gateway 192.168.10.1 ✓ Cek NOC!", true);
    }

    function doSitToggle() {
      if (working) return;
      if (sitting) {
        sitting = false;
        player.pos.copy(sitFrom);
        player.yaw = sitYaw;
        beep(330, 0.1, "sine", 0.1);
        return;
      }
      const nearS = nearestStation();
      const spot = nearS ? SIT_SPOTS.find((s) => s.id === nearS.id) : undefined;
      if (!spot) return;
      sitSpot = spot;
      sitting = true;
      sitFrom.copy(player.pos);
      sitYaw = player.yaw;
      player.pos.copy(spot.pos);
      beep(440, 0.1, "sine", 0.1);
    }

    function doAct() {
      if (working) return;
      if (talk) {
        doTalkAdvance();
        return;
      }
      if (sitting) {
        if (sitSpot.id === "pc") apiRef.current.openDesk(null, "tech");
        else if (sitSpot.id === "officePc") apiRef.current.openDesk("task", "office");
        else say("Santai dulu… tekan X untuk berdiri.", true);
        return;
      }
      const near = nearestStation();
      const nearNpc = nearestNpc();
      if (nearNpc) {
        openTalk(nearNpc);
        return;
      }
      // dispenser alat ukur: kereta lab + kotak lapangan
      if (near && (near.id === "cart" || near.id === "toolbox")) {
        dispenseOptional();
        return;
      }
      // dispenser alat jaringan
      if (near && near.id === "netrack") {
        dispenseNet();
        return;
      }
      // colok/cabut PC ↔ panel ↔ switch
      if (near && (near.id === "pc" || near.id === "patchpanel" || near.id === "mtRack")) {
        if (netAct(near)) return;
      }
      // ganti channel TV ruang istirahat
      if (near && near.id === "tv") {
        const ch = dist.cycleTv();
        say(`TV: ${dist.tvNames[ch]}.`, true);
        beep(700, 0.08, "sine", 0.08);
        return;
      }
      // ganti channel TV lab
      if (near && near.id === "tvLab") {
        const ch = lab.cycleTvLab();
        say(`TV lab: ${lab.tvLabNames[ch]}.`, true);
        beep(700, 0.08, "sine", 0.08);
        return;
      }
      // PC office: langsung buka desktop (daily task + notes)
      if (near && near.id === "officePc") {
        apiRef.current.openDesk("task", "office");
        return;
      }
      // papan sticky note office
      if (near && near.id === "stickyBoard") {
        apiRef.current.openSticky();
        return;
      }
      // meja crimping: susun warna → crimp → tes → ambil
      if (near && near.id === "crimpDesk") {
        crimpAct();
        return;
      }
      // dalam rumah warga: baca laporan / ambil case
      if (near && near.tag === "indoor") {
        indoorAct(near);
        return;
      }
      // inspeksi rak server
      if (near && RACK_INFO[near.id]) {
        say(RACK_INFO[near.id] as string, true);
        return;
      }
      // repair lapangan: E = splice ulang di titik repair case aktif
      const fc = FIELD_CASES[caseIdx];
      if (near && near.id === fc.repairAt && !ckRepaired && phase !== "done") {
        repairKind = "splice";
        working = { station: near, elapsed: 0, dur: 3.5 };
        workLabel = "Splice ulang…";
        lab.setWork(null, 0);
        lab.setLabelsVisible(false);
        beep(440, 0.1, "sine", 0.1);
        return;
      }
      if (stepIdx >= 8) return;
      const step = SPLICE_STEPS[stepIdx];
      if (!near || near.id !== step.station) {
        sfx.error();
        return;
      }
      if (step.takeTool && !hasItem(step.takeTool)) {
        // kembalikan alat troubleshoot dulu bila sedang dipegang
        if (isOptional(heldTool)) {
          showOptionalNearest(heldTool as ToolId);
          heldTool = null;
        }
        if (isNet(heldTool)) {
          shelveNet(heldTool as ToolId);
          heldTool = null;
        }
        // ambil alat
        if (step.takeTool === "kabel") hasCable = true;
        else heldTool = step.takeTool;
        lab.setToolVisible(step.takeTool, false);
        refreshHands();
        // Tahap 1 selesai langsung saat kabel diambil (tanpa fase kerja terpisah).
        if (stepIdx === 0 && step.takeTool === "kabel") {
          done[0] = true;
          stepIdx = 1;
          lab.setStationState(1, done);
          sfx.step();
        } else {
          sfx.pickup();
        }
        return;
      }
      if (step.needTool && !hasItem(step.needTool)) {
        sfx.error();
        return;
      }
      // mulai kerja
      working = { station: near, elapsed: 0, dur: step.seconds };
      workLabel = "";
      lab.setWork(near.id, 0);
      lab.setLabelsVisible(false);
      beep(440, 0.1, "sine", 0.1);
    }

    function doDrop() {
      if (working || !heldTool) return;
      if (isOptional(heldTool)) showOptionalNearest(heldTool);
      else if (isNet(heldTool)) shelveNet(heldTool);
      else lab.setToolVisible(heldTool, true);
      heldTool = null;
      refreshHands();
      beep(330, 0.1, "sine", 0.1);
    }

    /** Ganti baru (dropcore) — hanya case 1 di ODP-2. */
    function doReplace() {
      if (working) return;
      const near = nearestStation();
      const fc = FIELD_CASES[caseIdx];
      if (!near || near.id !== fc.repairAt || ckRepaired || phase === "done") {
        sfx.error();
        return;
      }
      if (!fc.replaceable) {
        say("Splitter & kabel OK — cukup splice ulang (E), tak perlu ganti.", true);
        return;
      }
      repairKind = "replace";
      working = { station: near, elapsed: 0, dur: 5 };
      workLabel = "Ganti dropcore…";
      lab.setWork(null, 0);
      lab.setLabelsVisible(false);
      beep(440, 0.1, "sine", 0.1);
    }

    /** Ganti ke case berikutnya (reset checklist case ini). */
    function nextCase(): void {
      if (working) return;
      caseIdx = (caseIdx + 1) % FIELD_CASES.length;
      ckMeasured = false;
      ckRepaired = false;
      ckVerified = false;
      phase = "diagnose";
      repairKind = null;
      talk = null;
      const fc = FIELD_CASES[caseIdx];
      field.setCaseVisual(fc.id, false);
      field.setBreakReveal(false);
      field.setOdp2Leak(false);
      field.setClosureGlow(false);
      redrawNoc();
      say(`Case ${caseIdx + 1}: ${fc.title} — ${fc.desc} ${fc.diagnoseHint}`, true);
    }

    /** Ambil case ke-i dari warga / laporan rumah. */
    function takeCase(i: number): void {
      if (working) return;
      if (solved[i]) {
        say(`Case ${i + 1} sudah selesai ✓`, true);
        talk = null;
        return;
      }
      caseIdx = i;
      ckMeasured = false;
      ckRepaired = false;
      ckVerified = false;
      phase = "diagnose";
      repairKind = null;
      talk = null;
      const fc = FIELD_CASES[caseIdx];
      field.setCaseVisual(fc.id, false);
      field.setBreakReveal(false);
      field.setOdp2Leak(false);
      field.setClosureGlow(false);
      redrawNoc();
      sfx.step();
      say(`Case ${i + 1} diambil: ${fc.title} — ${fc.diagnoseHint}`, true);
    }

    /** Interaksi di dalam rumah warga: laporan / ambil case / status ONT. */
    function indoorAct(st: StationDef): void {
      const mapped = HOUSE_CASE[st.id];
      const fc = FIELD_CASES[caseIdx];
      if (mapped !== undefined && !solved[mapped] && mapped !== caseIdx) {
        takeCase(mapped);
        return;
      }
      if (st.id === fc.checkpoint || (mapped !== undefined && mapped === caseIdx)) {
        const bad = !ckRepaired && phase !== "done";
        say(
          bad
            ? `${STATION_NAMES[st.id]}: lampu LOS merah, ONT tidak sinkron. Ukur OPM (F), lalu repair.`
            : `${STATION_NAMES[st.id]}: ONT normal ✓ Ukur OPM (F) untuk verifikasi.`,
          !bad,
        );
        return;
      }
      say(`${STATION_NAMES[st.id]}: ONT dalam rumah normal, tidak ada gangguan.`, true);
    }

    function say(text: string, ok: boolean) {
      readout = text;
      readoutOk = ok;
      if (ok) beep(880, 0.12, "sine", 0.12);
      else beep(220, 0.2, "square", 0.07);
    }

    /** Gunakan VFL / OPM / LAN tester yang sedang dipegang (tombol F). */
    function fireTool() {
      if (working) return;
      if (heldTool === "lantester") {
        const nearT = nearestStation();
        const at = nearT ? nearT.id : null;
        if (at === "pc") {
          if (!lanPc) say("Tester: tidak ada kabel tercolok di PC.", false);
          else if (netUp) say("Tester PC: 8/8 wiremap ✓ • 1 Gbps • straight-through ✓", true);
          else say("Tester PC: ujung tercolok, tapi rantai ke switch belum lengkap.", false);
        } else if (at === "patchpanel") {
          const ends = `${lanPanel ? "LAN✓" : "LAN✗"} ${patchPanelEnd ? "patch✓" : "patch✗"}`;
          if (netUp) say(`Tester panel port 1: ${ends} • link ke switch UP ✓`, true);
          else say(`Tester panel port 1: ${ends} • link DOWN.`, false);
        } else if (at === "mtRack") {
          if (!patchSw) say("Tester: ether2 kosong — colok patch cord dulu.", false);
          else if (netUp) say("Tester ether2: 8/8 wiremap ✓ • 1 Gbps full-duplex ✓", true);
          else say("Tester ether2: tercolok, tapi hulu (panel/PC) belum lengkap.", false);
        } else if (at === "crimpDesk") {
          runCrimpTest();
        } else {
          say("Dekatkan tester ke PC, panel patch, switch, atau meja crimping lalu tekan F.", true);
        }
        return;
      }
      if (!isOptional(heldTool)) {
        say("Ambil VFL / OPM di kereta (lab) atau kotak alat (gerbang).", true);
        return;
      }
      const near = nearestStation();
      const at = near ? near.id : null;
      const fc = FIELD_CASES[caseIdx];
      const faultLive = !ckRepaired && phase !== "done";
      if (heldTool === "vfl") {
        if (at === "tray") {
          lab.pulseFire(0xef4444);
          if (done[7]) say("VFL: cahaya merah tembus tray → ONT. Kontinuitas OK ✓", true);
          else say("VFL: cahaya berhenti di tray — sambungan tahap 8 belum ada.", false);
        } else if (at === "splicer") {
          if (stepIdx < 5 && !done[5]) {
            say("VFL: belum ada serat di splicer.", false);
          } else {
            vflFxUntil = performance.now() + 1800;
            lab.pulseFire(0xef4444);
            if (done[5]) say("VFL: cahaya tembus titik splice ✓ (loss 0,02 dB).", true);
            else say("VFL: cahaya BOCOR di gap serat — selesaikan splicing!", false);
          }
        } else if (at === "rak") {
          say("VFL: dropcore SM kontinuitas OK (jaket kuning → core biru).", true);
        } else if (at === "odp2") {
          if (caseIdx === 0 && faultLive) {
            breakRevealUntil = performance.now() + 4000;
            say("VFL: cahaya BERHENTI di tengah bentangan → ONT-C. Titik putus menyala!", false);
          } else if (caseIdx === 1 && faultLive) {
            leakUntil = performance.now() + 4000;
            say("VFL: cahaya BOCOR di tray ODP-2 — splice ulang (E)!", false);
          } else {
            say("VFL: tembus ODP-2 ✓", true);
          }
        } else if (at === "houseC") {
          if (caseIdx === 0 && faultLive) say("VFL: TIDAK tembus — dropcore putus di tengah.", false);
          else if (caseIdx === 1 && faultLive) say("VFL: tembus tapi redup (hulu ODP-2).", false);
          else say("VFL: tembus ke ONT-C ✓", true);
        } else if (at === "closure") {
          if (caseIdx === 2 && faultLive) {
            closureGlowUntil = performance.now() + 4000;
            say("VFL: BOCOR di port Core 3! Ukur OPM per-core lalu splice ulang (E).", false);
          } else {
            say("VFL: tembus closure MM ✓ (4 core OK).", true);
          }
        } else if (at === "odc" || at === "odp1" || at === "houseA" || at === "houseB" || at === "houseD") {
          if (caseIdx === 1 && faultLive && at === "houseD") say("VFL: tembus tapi redup (hulu ODP-2).", false);
          else say(`VFL: tembus ${STATION_NAMES[at]} ✓`, true);
        } else {
          say("Arahkan VFL ke rak, splicer, ODP lab, ODC/ODP, rumah, atau closure.", true);
        }
      } else {
        // --- OPM ---
        if (at === "tray") {
          if (complete) say("OPM: −19,4 dBm ✓ — LOS hijau, pelanggan online.", true);
          else say("OPM: −40,0 dBm ✗ — LOS merah, jalur putus.", false);
        } else if (at === "splicer") {
          say("OPM mengukur di ujung (ODP/ONT), bukan di tengah splice.", true);
        } else if (at === "rak") {
          say("OPM: daya kirim +2,1 dBm (referensi sisi OLT).", true);
        } else if (at === fc.checkpoint) {
          const bad = faultLive ? OPM_BAD[fc.id]?.[at as string] : undefined;
          if (bad) {
            ckMeasured = true;
            redrawNoc();
            say(`OPM ${STATION_NAMES[fc.checkpoint]}: ${bad}`, false);
          } else if (ckRepaired && !ckVerified) {
            ckMeasured = true;
            ckVerified = true;
            closedCount++;
            phase = "done";
            solved[caseIdx] = true;
            redrawNoc();
            sfx.win();
            say(`Case SELESAI ✓ ${fc.title} — normal ${OPM_GOOD[fc.checkpoint]}. N: case berikut.`, true);
          } else {
            say(`OPM ${STATION_NAMES[fc.checkpoint]}: ${OPM_GOOD[fc.checkpoint]}`, true);
          }
        } else if (at === "houseC" || at === "houseD") {
          if (caseIdx === 1 && faultLive) say(`OPM ${STATION_NAMES[at]}: −29,8 dBm ✗ (hulu ODP-2 bermasalah).`, false);
          else say(`OPM ${STATION_NAMES[at]}: ${OPM_GOOD[at]}`, true);
        } else if (at && OPM_GOOD[at]) {
          say(`OPM ${STATION_NAMES[at]}: ${OPM_GOOD[at]}`, true);
        } else {
          say("Bawa OPM ke titik ukur: ODP, rumah, closure, atau tray lab.", true);
        }
      }
    }

    function finishWork() {
      if (!working) return;
      if (netPending) {
        const f = netPending;
        netPending = null;
        workLabel = "";
        lab.setWork(null, 0);
        lab.setLabelsVisible(true);
        arcSound(false);
        working = null;
        f();
        return;
      }
      if (repairKind) {
        const fc = FIELD_CASES[caseIdx];
        ckRepaired = true;
        phase = "verify";
        field.setCaseVisual(fc.id, true);
        lab.setWork(null, 0);
        lab.setLabelsVisible(true);
        arcSound(false);
        redrawNoc();
        if (repairKind === "replace") say(`Dropcore baru terpasang — verifikasi OPM di ${STATION_NAMES[fc.checkpoint]}.`, true);
        else say(`Splice ulang selesai — verifikasi OPM di ${STATION_NAMES[fc.checkpoint]}.`, true);
        sfx.step();
        working = null;
        repairKind = null;
        workLabel = "";
        return;
      }
      const idx = stepIdx;
      done[idx] = true;
      lab.setWork(null, 0);
      lab.setLabelsVisible(true);
      arcSound(false);
      // alat kembali ke meja
      if (heldTool) {
        lab.setToolVisible(heldTool, true);
        heldTool = null;
      }
      stepIdx += 1;
      lab.setStationState(Math.min(stepIdx, 7), done);
      refreshHands();
      if (stepIdx >= 8) {
        complete = true;
        lab.setComplete(true);
        hasCable = false;
        refreshHands();
        sfx.win();
      } else {
        sfx.step();
      }
      working = null;
    }

    function doReset() {
      working = null;
      netPending = null;
      workLabel = "";
      sitting = false;
      arcSound(false);
      lab.setWork(null, 0);
      lab.setLabelsVisible(true);
      stepIdx = 0;
      done = new Array(8).fill(false);
      hasCable = false;
      heldTool = null;
      complete = false;
      const all: ToolId[] = ["kabel", "stripper", "wipe", "cleaver", "sleeve", "vfl", "opm"];
      for (const t of all) {
        lab.setToolVisible(t, true);
        if (t === "vfl" || t === "opm") field.setToolboxVisible(t, true);
      }
      lab.setStationState(0, done);
      lab.setComplete(false);
      lab.setSplicerVfl(false);
      vflFxUntil = 0;
      readout = "";
      readoutOk = true;
      caseIdx = 0;
      phase = "diagnose";
      ckMeasured = false;
      ckRepaired = false;
      ckVerified = false;
      closedCount = 0;
      repairKind = null;
      field.setCaseVisual(FIELD_CASES[0].id, false);
      field.setBreakReveal(false);
      field.setOdp2Leak(false);
      field.setClosureGlow(false);
      lanPc = false;
      lanPanel = false;
      patchPanelEnd = false;
      patchSw = false;
      netUp = false;
      vlanUp = false;
      netCycle = -1;
      for (const t of NET_ORDER) srv.setNetToolVisible(t, true);
      srv.setNetToolVisible("lancable", false); // latihan crimp diulang dari awal
      crimpDone = false;
      crimpPass = false;
      crimpOpenRef.current = false;
      setCrimp({
        open: false,
        mode: "straight",
        a: shuffledWires(),
        b: shuffledWires(),
        msg: "",
        pass: null,
        leds: [],
      });
      srv.setNetLink({ lanPc, lanPanel, patchPanel: patchPanelEnd, patchSw, up: netUp });
      deskOpenRef.current = false;
      deskStation = "pc";
      setDesk({ open: false, app: null, source: "tech" });
      setTerm({ lines: [], step: 0, done: false });
      gameMin = 480;
      solved = [false, false, false];
      talk = null;
      night = isNightAt(gameMin);
      applyEnv();
      redrawNoc();
      refreshHands();
      player.pos.copy(SPAWN);
      player.yaw = 0;
      player.pitch = -0.08;
      beep(392, 0.12, "sine", 0.1);
    }

    function doTogglePov() {
      player.pov = player.pov === "third" ? "first" : "third";
      beep(600, 0.08, "sine", 0.08);
    }
    function doToggleMute() {
      muted = !muted;
      if (muted) arcSound(false);
    }
    // ---- cuaca + waktu distrik ----
    let night = isNightAt(gameMin);
    let rain = false;
    function applyEnv() {
      const bg = night ? (rain ? 0x05080f : 0x0a1220) : rain ? 0x5a6b7d : 0x87b5e0;
      (scene.background as THREE.Color).set(bg);
      const fog = scene.fog as THREE.Fog;
      fog.color.set(bg);
      if (!night && !rain) {
        fog.near = 30;
        fog.far = 95;
      } else if (!night) {
        fog.near = 20;
        fog.far = 60;
      } else if (rain) {
        fog.near = 16;
        fog.far = 52;
      } else {
        fog.near = 24;
        fog.far = 70;
      }
      field.setNightField(night);
      dist.setNight(night);
      dist.setRain(rain);
    }
    function doToggleTime() {
      // lompat jam: malam → 09:00, siang → 21:00
      const dayStart = Math.floor(gameMin / 1440) * 1440;
      const h = gameMin - dayStart;
      if (night) gameMin = h < 540 ? dayStart + 540 : dayStart + 1440 + 540;
      else gameMin = dayStart + 1260;
      night = isNightAt(gameMin);
      applyEnv();
      beep(night ? 330 : 660, 0.12, "sine", 0.1);
      say(
        night
          ? `Malam hari (${formatClock(gameMin)}) — lampu jalan & jendela menyala.`
          : `Siang hari (${formatClock(gameMin)}) — visibilitas penuh.`,
        true,
      );
    }
    function doToggleRain() {
      rain = !rain;
      applyEnv();
      beep(rain ? 240 : 520, 0.12, "sine", 0.1);
      say(rain ? "Hujan turun — teknisi tetap siaga." : "Hujan reda — langit cerah.", true);
    }
    applyEnv();
    apiRef.current = {
      act: doAct,
      drop: doDrop,
      togglePov: doTogglePov,
      reset: doReset,
      toggleMute: doToggleMute,
      fireTool,
      replaceLine: doReplace,
      nextCase,
      takeCase,
      talkAdvance: doTalkAdvance,
      talkClose: doTalkClose,
      unplugNet,
      completeVlan,
      openDesk: (app = null, source = "tech") => {
        deskOpenRef.current = true;
        deskStation = source === "office" ? "officePc" : "pc";
        setDesk((d) => ({ open: true, app: app ?? d.app, source }));
        if (source === "tech") {
          setTerm((t) => (t.lines.length ? t : { ...t, lines: [...TERM_INTRO] }));
        }
      },
      closeDesk: () => {
        deskOpenRef.current = false;
        setDesk((d) => ({ ...d, open: false }));
      },
      openSticky: () => {
        stickyOpenRef.current = true;
        setStickyOpen(true);
      },
      closeSticky: () => {
        stickyOpenRef.current = false;
        setStickyOpen(false);
      },
      openCrimp: () => {
        crimpOpenRef.current = true;
        setCrimp((c) => ({ ...c, open: true }));
      },
      closeCrimp: () => {
        crimpOpenRef.current = false;
        setCrimp((c) => ({ ...c, open: false }));
      },
      crimpDo: (mode, a, b) => crimpApiDo(mode, a, b),
      sitToggle: doSitToggle,
      toggleTime: doToggleTime,
      toggleRain: doToggleRain,
      toggleCal: () => setShowCal((v) => !v),
    };


    // ---------------------------------------------------------------- input
    function onKeyDown(e: KeyboardEvent) {
      if (e.repeat) return;
      if (crimpOpenRef.current) {
        if (e.code === "Escape") apiRef.current.closeCrimp();
        return;
      }
      if (stickyOpenRef.current) {
        if (e.code === "Escape") apiRef.current.closeSticky();
        return;
      }
      if (deskOpenRef.current) {
        if (e.code === "Escape") apiRef.current.closeDesk();
        return;
      }
      if (e.code === "Escape") {
        if (showCalRef.current) apiRef.current.toggleCal();
        else if (sitting) doSitToggle();
        else if (talk) doTalkClose();
        return;
      }
      keys.add(e.code);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === "KeyE") doAct();
      else if (e.code === "KeyF") fireTool();
      else if (e.code === "KeyG") doReplace();
      else if (e.code === "KeyN") nextCase();
      else if (e.code === "KeyQ") doDrop();
      else if (e.code === "KeyV") {
        if (!sitting) doTogglePov();
      } else if (e.code === "KeyR") doReset();
      else if (e.code === "KeyM") doToggleMute();
      else if (e.code === "KeyT") doToggleTime();
      else if (e.code === "KeyC") doToggleRain();
      else if (e.code === "KeyH") apiRef.current.toggleCal();
      else if (e.code === "KeyX") doSitToggle();
    }
    function onKeyUp(e: KeyboardEvent) {
      keys.delete(e.code);
    }
    function onMouseMove(e: MouseEvent) {
      if (locked) {
        player.yaw -= e.movementX * 0.0026;
        player.pitch -= e.movementY * 0.0026;
      } else if (dragging) {
        player.yaw -= (e.clientX - lastLX) * 0.005;
        player.pitch -= (e.clientY - lastLY) * 0.005;
        lastLX = e.clientX;
        lastLY = e.clientY;
      }
      player.pitch = Math.max(-1.15, Math.min(1.15, player.pitch));
    }
    function onCanvasDown(e: PointerEvent) {
      if (isTouch) return;
      dragging = true;
      lastLX = e.clientX;
      lastLY = e.clientY;
      if (!locked) {
        try {
          const req = renderer.domElement.requestPointerLock() as unknown as
            | Promise<void>
            | undefined;
          if (req && typeof req.catch === "function") req.catch(() => {});
        } catch {
          /* abaikan */
        }
      }
      ac();
    }
    function onUp() {
      dragging = false;
    }
    function onLockChange() {
      locked = document.pointerLockElement === renderer.domElement;
    }
    function onCtx(e: Event) {
      e.preventDefault();
    }

    // sentuh: joystick kiri + lihat kanan
    let joyId: number | null = null;
    let joyOX = 0;
    let joyOY = 0;
    let lookId: number | null = null;
    let lookLX = 0;
    let lookLY = 0;
    function onTouchStart(e: TouchEvent) {
      ac();
      const rect = renderer.domElement.getBoundingClientRect();
      for (const t of Array.from(e.changedTouches)) {
        const x = t.clientX - rect.left;
        if (x < rect.width * 0.42 && joyId === null) {
          joyId = t.identifier;
          joyOX = t.clientX;
          joyOY = t.clientY;
        } else if (lookId === null) {
          lookId = t.identifier;
          lookLX = t.clientX;
          lookLY = t.clientY;
        }
      }
    }
    function onTouchMove(e: TouchEvent) {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyId) {
          joy.x = Math.max(-1, Math.min(1, (t.clientX - joyOX) / 55));
          joy.y = Math.max(-1, Math.min(1, (t.clientY - joyOY) / 55));
        } else if (t.identifier === lookId) {
          player.yaw -= (t.clientX - lookLX) * 0.006;
          player.pitch -= (t.clientY - lookLY) * 0.006;
          player.pitch = Math.max(-1.15, Math.min(1.15, player.pitch));
          lookLX = t.clientX;
          lookLY = t.clientY;
        }
      }
      if (e.cancelable) e.preventDefault();
    }
    function onTouchEnd(e: TouchEvent) {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyId) {
          joyId = null;
          joy.x = 0;
          joy.y = 0;
        }
        if (t.identifier === lookId) lookId = null;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointerdown", onCanvasDown);
    renderer.domElement.addEventListener("touchstart", onTouchStart, { passive: true });
    renderer.domElement.addEventListener("touchmove", onTouchMove, { passive: false });
    renderer.domElement.addEventListener("touchend", onTouchEnd);
    renderer.domElement.addEventListener("touchcancel", onTouchEnd);
    document.addEventListener("pointerlockchange", onLockChange);
    renderer.domElement.addEventListener("contextmenu", onCtx);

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

    // ---------------------------------------------------------------- loop
    const clock = createTimer();
    let lastNow = performance.now();
    let raf = 0;
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const lookSm = new THREE.Vector3(0, 1.4, -2);
    const fwd = new THREE.Vector3();
    const headPos = new THREE.Vector3();
    const boomEnd = new THREE.Vector3();
    let boomShort = 1;
    let camInit = false;
    let lastHudKey = "";
    let promptCache = "";

    function dirFromYawPitch(out: THREE.Vector3): THREE.Vector3 {
      const cp = Math.cos(player.pitch);
      out.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
      return out;
    }

    function collide() {
      const b = bounds;
      player.pos.x = Math.max(b.minX, Math.min(b.maxX, player.pos.x));
      player.pos.z = Math.max(b.minZ, Math.min(b.maxZ, player.pos.z));
      const R = 0.34;
      for (const c of allColliders) {
        const nx = Math.max(c.minX, Math.min(c.maxX, player.pos.x));
        const nz = Math.max(c.minZ, Math.min(c.maxZ, player.pos.z));
        const dx = player.pos.x - nx;
        const dz = player.pos.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < R * R) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            player.pos.x = nx + (dx / d) * R;
            player.pos.z = nz + (dz / d) * R;
          } else {
            // di dalam kotak: dorong via sisi terdekat
            const pl = player.pos.x - c.minX;
            const pr = c.maxX - player.pos.x;
            const pn = player.pos.z - c.minZ;
            const pf = c.maxZ - player.pos.z;
            const m = Math.min(pl, pr, pn, pf);
            if (m === pl) player.pos.x = c.minX - R;
            else if (m === pr) player.pos.x = c.maxX + R;
            else if (m === pn) player.pos.z = c.minZ - R;
            else player.pos.z = c.maxZ + R;
          }
        }
      }
    }

    function angleLerp(a: number, b: number, k: number): number {
      let d = (b - a) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return a + d * k;
    }

    function animate() {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      // waktu nyata untuk gerak & durasi kerja (tidak melambat saat fps rendah)
      const nowMs = performance.now();
      const rawDt = Math.min(Math.max((nowMs - lastNow) / 1000, 0), 0.5);
      lastNow = nowMs;
      // jam game: 1 detik nyata = 1 menit game; siang/malam mengikuti jam
      gameMin += rawDt;
      const wantNight = isNightAt(gameMin);
      if (wantNight !== night) {
        night = wantNight;
        applyEnv();
      }

      // --- gerak ---
      let ix = 0;
      let iz = 0;
      if (!working && !sitting) {
        if (keys.has("KeyW") || keys.has("ArrowUp")) iz += 1;
        if (keys.has("KeyS") || keys.has("ArrowDown")) iz -= 1;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
        ix += joy.x;
        iz -= joy.y;
      }
      const moving = Math.min(1, Math.hypot(ix, iz));
      const running = keys.has("ShiftLeft") || keys.has("ShiftRight");
      const speed = running ? 4.4 : 2.7;
      if (moving > 0.01) {
        const sy = Math.sin(player.yaw);
        const cy = Math.cos(player.yaw);
        // maju = (-sy, -cy), kanan = (cy, -sy)
        const mx = (-sy * iz + cy * ix) / Math.max(1, moving);
        const mz = (-cy * iz - sy * ix) / Math.max(1, moving);
        // substep ≤15 cm agar tabrakan tetap akurat di fps berapa pun
        const total = speed * rawDt * Math.min(1, moving);
        const n = Math.max(1, Math.ceil(total / 0.15));
        for (let i = 0; i < n; i++) {
          player.pos.x += mx * (total / n);
          player.pos.z += mz * (total / n);
          collide();
        }
        charRot = angleLerp(charRot, Math.atan2(mx, mz), Math.min(1, dt * 10));
      }
      collide();
      if (working) {
        const s = working.station;
        charRot = angleLerp(
          charRot,
          Math.atan2(s.camLook.x - player.pos.x, s.camLook.z - player.pos.z),
          Math.min(1, dt * 6),
        );
      } else if (sitting) {
        charRot = angleLerp(charRot, sitSpot.yaw, Math.min(1, dt * 6));
      }

      // --- kerja ---
      if (working) {
        working.elapsed += rawDt;
        const p = Math.min(1, working.elapsed / working.dur);
        lab.setWork(working.station.id, p);
        if (working.station.id === "splicer") {
          arcSound(p > 0.42 && p < 0.68 && !muted);
        }
        if (p >= 1) finishWork();
      }

      // --- teknisi (disembunyikan saat makro agar tidak menutupi meja) ---
      tech.update(dt, t, working || sitting ? 0 : moving * (running ? 2 : 1), working !== null, sitting);
      tech.group.position.copy(player.pos);
      tech.group.position.y += tech.sitOffset();
      tech.group.rotation.y = charRot;
      tech.group.visible = working === null;
      tech.head.visible = player.pov === "third" && boomShort > 0.45;

      // --- kamera ---
      dirFromYawPitch(fwd);
      headPos.set(player.pos.x, player.pos.y + 1.5, player.pos.z);
      if (working) {
        desiredPos.copy(working.station.camPos);
        desiredLook.copy(working.station.camLook);
      } else if (sitting) {
        desiredPos.set(...sitSpot.cam);
        desiredLook.set(...sitSpot.look);
      } else if (player.pov === "third") {
        boomEnd.copy(headPos).addScaledVector(fwd, -3.4);
        boomEnd.y += 0.55;
        // pendekkan boom saat menabrak dinding/rak agar kamera tetap di ruangan
        let boomT = 1;
        for (let i = 1; i <= 12; i++) {
          const tt = i / 12;
          const px = headPos.x + (boomEnd.x - headPos.x) * tt;
          const py = headPos.y + (boomEnd.y - headPos.y) * tt;
          const pz = headPos.z + (boomEnd.z - headPos.z) * tt;
          if (py >= 2.6) continue;
          let hit = false;
          for (const c of allColliders) {
            const R = 0.3;
            if (px > c.minX - R && px < c.maxX + R && pz > c.minZ - R && pz < c.maxZ + R) {
              hit = true;
              break;
            }
          }
          if (hit) {
            boomT = (i - 1) / 12;
            break;
          }
        }
        boomT = Math.max(boomT, 0.25);
        boomShort = boomT;
        desiredPos.copy(headPos).lerp(boomEnd, boomT);
        desiredPos.x = Math.max(-19.5, Math.min(21.5, desiredPos.x));
        desiredPos.y = Math.max(0.4, Math.min(3.3, desiredPos.y));
        desiredPos.z = Math.max(-21.0, Math.min(65.0, desiredPos.z));
        // dorong sisa keluar dari collider agar tidak masuk rak/dinding
        for (const c of allColliders) {
          const R = 0.3;
          if (
            desiredPos.x > c.minX - R &&
            desiredPos.x < c.maxX + R &&
            desiredPos.z > c.minZ - R &&
            desiredPos.z < c.maxZ + R &&
            desiredPos.y < 2.6
          ) {
            const pl = desiredPos.x - (c.minX - R);
            const pr = c.maxX + R - desiredPos.x;
            const pn = desiredPos.z - (c.minZ - R);
            const pf = c.maxZ + R - desiredPos.z;
            const m = Math.min(pl, pr, pn, pf);
            if (m === pl) desiredPos.x = c.minX - R;
            else if (m === pr) desiredPos.x = c.maxX + R;
            else if (m === pn) desiredPos.z = c.minZ - R;
            else desiredPos.z = c.maxZ + R;
          }
        }
        desiredLook.copy(headPos).addScaledVector(fwd, 2.2);
        // boom pendek (ruang sempit): bidik sedikit ke atas agar teknisi tak menutupi layar
        if (boomT < 0.5) desiredLook.y += (0.5 - boomT) * 1.6;
      } else {
        desiredPos.set(player.pos.x, player.pos.y + 1.62, player.pos.z).addScaledVector(fwd, 0.12);
        desiredLook.copy(desiredPos).addScaledVector(fwd, 3);
      }
      if (!camInit) {
        camera.position.copy(desiredPos);
        lookSm.copy(desiredLook);
        camInit = true;
      } else {
        const k = 1 - Math.exp(-dt * (working ? 4.5 : 10));
        camera.position.lerp(desiredPos, k);
        lookSm.lerp(desiredLook, k);
      }
      camera.lookAt(lookSm);

      // --- marker target ---
      const step = stepIdx < 8 ? SPLICE_STEPS[stepIdx] : null;
      const targetStation = step ? lab.stations.find((s) => s.id === step.station) ?? null : null;
      lab.updateTarget(complete ? null : (targetStation ? targetStation.pos : null), t);
      lab.updateAmbient(t, dt);
      lab.setSplicerVfl(performance.now() < vflFxUntil);
      srv.updateAmbient(t, dt);
      field.updateAmbient(t, dt, player.pos.x, player.pos.z);
      dist.updateAmbient(t, dt, player.pos.x, player.pos.z);
      const fxNow = performance.now();
      const brk = fxNow < breakRevealUntil;
      if (brk !== prevBreak) {
        prevBreak = brk;
        field.setBreakReveal(brk);
      }
      const lek = fxNow < leakUntil;
      if (lek !== prevLeak) {
        prevLeak = lek;
        field.setOdp2Leak(lek);
      }
      const cgl = fxNow < closureGlowUntil;
      if (cgl !== prevClosureGlow) {
        prevClosureGlow = cgl;
        field.setClosureGlow(cgl);
      }

      // --- prompt + HUD ---
      let prompt = "";
      let canAct = false;
      const near = nearestStation();
      const npcNear = !working && !sitting ? nearestNpc() : null;
      if (talk) {
        const a = talkAction();
        prompt = a ? `E — ${a.label}  •  Esc: tutup` : "E: lanjut • Esc: tutup";
        canAct = true;
      } else if (!working && sitting) {
        prompt =
          sitSpot.id === "pc" || sitSpot.id === "officePc"
            ? "Duduk — E: gunakan PC • X: berdiri"
            : "Duduk santai — X: berdiri";
        canAct = (sitSpot.id === "pc" || sitSpot.id === "officePc") && !deskOpenRef.current;
      } else if (!working && npcNear) {
        prompt = `E — Bicara dengan ${npcNear.def.name}`;
        canAct = true;
      } else if (!working && near && (near.id === "sofa" || near.id === "sofaLab" || near.id === "beanbag")) {
        prompt =
          near.id === "beanbag"
            ? "Beanbag chill — Tekan X untuk duduk"
            : near.id === "sofaLab"
              ? "Sofa lab — Tekan X untuk duduk"
              : "Sofa istirahat — Tekan X untuk duduk";
        canAct = false;
      } else if (!working && near && near.id === "tv") {
        prompt = "Tekan E — Ganti channel TV";
        canAct = true;
      } else if (!working && near && near.id === "tvLab") {
        prompt = "Tekan E — Ganti channel TV lab";
        canAct = true;
      } else if (!working && near && near.id === "officePc") {
        prompt = "Tekan E — Buka PC Office (daily task) • X: duduk";
        canAct = true;
      } else if (!working && near && near.id === "stickyBoard") {
        prompt = "Tekan E — Tulis sticky note";
        canAct = true;
      } else if (!working && near && near.tag === "indoor") {
        const mapped = HOUSE_CASE[near.id];
        if (mapped !== undefined && !solved[mapped] && mapped !== caseIdx) {
          prompt = `Tekan E — Ganti & ambil case: ${FIELD_CASES[mapped].title}`;
          canAct = true;
        } else {
          prompt = `${STATION_NAMES[near.id]} (dalam) • E: periksa • F: ukur OPM`;
          canAct = true;
        }
      } else if (!working && near && (near.id === "cart" || near.id === "toolbox")) {
        if (heldTool === null) {
          prompt = "Tekan E — Ambil VFL laser (opsional)";
          canAct = true;
        } else if (heldTool === "vfl") {
          prompt = "Tekan E — Tukar ke OPM  •  F: gunakan VFL";
          canAct = true;
        } else if (heldTool === "opm") {
          prompt = "Tekan E — Simpan OPM  •  F: gunakan OPM";
          canAct = true;
        } else {
          prompt = `Tangan penuh — Q dulu untuk simpan ${TOOL_NAMES[heldTool]}`;
        }
      } else if (!working && near && near.id === "netrack") {
        if (heldTool !== null && !isNet(heldTool)) {
          prompt = `Tangan penuh — Q dulu untuk simpan ${TOOL_NAMES[heldTool]}`;
        } else {
          prompt = crimpPass
            ? "Tekan E — Ambil / tukar alat (LAN → patch → tester)"
            : "Tekan E — Ambil alat • kabel LAN: crimp dulu di meja crimping";
          canAct = true;
        }
      } else if (!working && near && (near.id === "pc" || near.id === "patchpanel")) {
        const np = netPrompt(near.id);
        prompt = np.text;
        canAct = np.act;
      } else if (!working && near && near.id === "crimpDesk") {
        prompt = crimpPrompt();
        canAct = true;
      } else if (!working && near && RACK_INFO[near.id]) {
        if (near.id === "mtRack" && (heldTool === "patchcord" || (heldTool === null && patchSw))) {
          prompt =
            heldTool === "patchcord" && patchSw
              ? "Tekan E — Cabut patch cord dari switch"
              : heldTool
                ? "Tekan E — Colok patch cord ke switch (ether2)"
                : "Tekan E — Cabut patch cord dari switch";
          canAct = true;
        } else {
          prompt = `Tekan E — Inspeksi ${STATION_NAMES[near.id]}`;
          canAct = true;
        }
      } else if (!working && near && FIELD_POINTS.has(near.id)) {
        const fc = FIELD_CASES[caseIdx];
        if (near.id === fc.repairAt && !ckRepaired && phase !== "done") {
          prompt = `Tekan E — Splice ulang${fc.replaceable ? "  •  G: Ganti baru" : ""}`;
          canAct = true;
        } else if (near.id === fc.checkpoint) {
          prompt = `${STATION_NAMES[near.id]} • F: ukur OPM`;
        } else {
          prompt = `${STATION_NAMES[near.id]} • F: ukur`;
        }
      } else if (!working && step) {
        if (!near) {
          prompt = heldTool
            ? `Bawa ${TOOL_NAMES[heldTool]} ke ${STATION_NAMES[step.station]} — Q: simpan`
            : `Jalan ke ${STATION_NAMES[step.station]} (ikuti lingkaran oranye)`;
        } else if (near.id !== step.station) {
          prompt = `${STATION_NAMES[near.id]} — tahap ini: ${step.title} di ${STATION_NAMES[step.station]}`;
        } else if (step.takeTool && !hasItem(step.takeTool)) {
          prompt = `Tekan E — Ambil ${TOOL_NAMES[step.takeTool]}`;
          canAct = true;
        } else if (step.needTool && !hasItem(step.needTool)) {
          prompt = `Butuh ${TOOL_NAMES[step.needTool]} dulu`;
        } else {
          prompt = `Tekan E — ${step.action}`;
          canAct = true;
        }
      } else if (working) {
        prompt = workLabel || (step ? `${step.title}…` : "Bekerja…");
      } else if (complete) {
        prompt = "Splicing selesai — LOS hijau ✓  (R: ulangi)";
      }
      // petunjuk F saat pegang alat ukur di dekat titik yang bisa diuji
      if (!working && (isOptional(heldTool) || heldTool === "lantester")) {
        const at = near ? near.id : null;
        const testable =
          at === "rak" ||
          at === "splicer" ||
          at === "tray" ||
          at === "pc" ||
          at === "patchpanel" ||
          at === "mtRack" ||
          at === "crimpDesk" ||
          (at !== null && FIELD_POINTS.has(at));
        if (testable && !prompt.includes("F:")) {
          const toolName = heldTool === "vfl" ? "VFL" : heldTool === "opm" ? "OPM" : "tester";
          prompt += `  •  F: gunakan ${toolName}`;
        }
      }
      // desktop PC tertutup otomatis saat teknisi menjauh
      if (deskOpenRef.current && (!near || near.id !== deskStation)) apiRef.current.closeDesk();
      if (stickyOpenRef.current && (!near || near.id !== "stickyBoard")) apiRef.current.closeSticky();
      if (crimpOpenRef.current && (!near || near.id !== "crimpDesk")) apiRef.current.closeCrimp();
      if (prompt !== promptCache) promptCache = prompt;

      const progress = working ? Math.round((working.elapsed / working.dur) * 20) / 20 : 0;
      let heldLabel = "Tangan kosong";
      if (heldTool === "lancable" && lanPc !== lanPanel) {
        heldLabel = `Kabel LAN (1 ujung di ${lanPc ? "PC" : "panel"})`;
      } else if (heldTool === "patchcord" && patchPanelEnd !== patchSw) {
        heldLabel = `Patch cord (1 ujung di ${patchSw ? "switch" : "panel"})`;
      } else if (heldTool) {
        heldLabel = TOOL_NAMES[heldTool];
      } else if (hasCable) {
        heldLabel = "Kabel dropcore";
      }
      const checks = `${ckMeasured ? "1" : "0"}${ckRepaired ? "1" : "0"}${ckVerified ? "1" : "0"}`;
      const clockStr = formatClock(gameMin);
      const talkAct = talkAction();
      const talkKey = talk
        ? `${talk.def.id}|${talk.idx}|${talk.lines[talk.idx]}|${talkAct ? talkAct.caseIdx : ""}`
        : "";
      const key = [
        stepIdx, done.map((d) => (d ? "1" : "0")).join(""), promptCache,
        canAct ? 1 : 0, player.pov, locked ? 1 : 0, working ? 1 : 0,
        progress, complete ? 1 : 0, heldLabel, muted ? 1 : 0,
        readout, readoutOk ? 1 : 0, caseIdx, phase, checks, closedCount,
        netUp ? 1 : 0, vlanUp ? 1 : 0, sitting ? 1 : 0, night ? 1 : 0, rain ? 1 : 0,
        clockStr, talkKey,
      ].join("|");
      if (key !== lastHudKey) {
        lastHudKey = key;
        setHud({
          stepIdx,
          doneKey: done.map((d) => (d ? "1" : "0")).join(""),
          prompt: promptCache,
          canAct,
          pov: player.pov,
          locked,
          working: working !== null,
          progress,
          complete,
          held: heldLabel,
          muted,
          isTouch,
          readout,
          readoutOk,
          caseIdx,
          phase,
          checks,
          closed: closedCount,
          netUp,
          vlanUp,
          sitting,
          night,
          rain,
          clock: clockStr,
          talk: talk
            ? {
                name: talk.def.name,
                text: talk.lines[talk.idx],
                idx: talk.idx,
                total: talk.lines.length,
                action: talkAct,
              }
            : null,
        });
      }

      renderer.render(scene, camera);
    }
    animate();

    return () => {
      cancelAnimationFrame(raf);
      arcSound(false);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointerdown", onCanvasDown);
      renderer.domElement.removeEventListener("touchstart", onTouchStart);
      renderer.domElement.removeEventListener("touchmove", onTouchMove);
      renderer.domElement.removeEventListener("touchend", onTouchEnd);
      renderer.domElement.removeEventListener("touchcancel", onTouchEnd);
      document.removeEventListener("pointerlockchange", onLockChange);
      renderer.domElement.removeEventListener("contextmenu", onCtx);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      disposeObject(tech.group);
      disposeLab(lab);
      disposeObject(srv.group);
      disposeObject(field.group);
      disposeObject(dist.group);
      scene.clear();
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  const step = hud.stepIdx < 8 ? SPLICE_STEPS[hud.stepIdx] : null;
  const talk = hud.talk;
  const talkCaseIdx = talk?.action?.caseIdx ?? null;

  function addTask(): void {
    const text = taskInput.trim();
    if (!text) return;
    setTaskInput("");
    setTasks((ts) => [...ts, { id: Date.now(), text, done: false, when: hud.clock }]);
  }

  function addSticky(): void {
    const text = stickyInput.trim();
    if (!text) return;
    setStickyInput("");
    setStickies((ss) => [...ss.slice(-11), { id: Date.now(), text: text.slice(0, 80), color: stickyColor }]);
  }

  function delSticky(id: number): void {
    setStickies((ss) => ss.filter((s) => s.id !== id));
  }

  // ------------------------------------------------------- panel crimping
  function cycleWire(end: "a" | "b", idx: number): void {
    setCrimp((c) => {
      const arr = [...(end === "a" ? c.a : c.b)];
      arr[idx] = (arr[idx] + 1) % 8;
      return { ...c, ...(end === "a" ? { a: arr } : { b: arr }), msg: "", pass: null, leds: [] };
    });
  }
  function shuffleEnd(end: "a" | "b"): void {
    setCrimp((c) => ({ ...c, ...(end === "a" ? { a: shuffledWires() } : { b: shuffledWires() }), msg: "", pass: null, leds: [] }));
  }
  function wireBg(w: { c: string; stripe: string | null }): string {
    return w.stripe ? `repeating-linear-gradient(135deg, ${w.c} 0 3px, ${w.stripe} 3px 5px)` : w.c;
  }

  function stationFor(id: StationId): string {
    return STATION_NAMES[id];
  }

  // ------------------------------------------------------- terminal MikroTik
  function termSubmit(raw: string): void {
    const cmd = raw.trim();
    if (!cmd) return;
    setTermInput("");
    const t = termRef.current;
    const lines: TermLine[] = [...t.lines, { text: `[admin@MikroTik] > ${cmd}`, cls: "cmd" }];
    const c = cmd.toLowerCase().replace(/\s+/g, " ");
    const push = (text: string, cls: TermLine["cls"] = "") => lines.push({ text, cls });
    const taskLine = (i: number) => push(`Tugas ${i + 1}: ${VLAN_TASKS[i]}`, "dim");
    if (c === "help") {
      lines.push(...TERM_HELP);
      setTerm({ ...t, lines });
      return;
    }
    if (c === "clear") {
      setTerm({ ...t, lines: [] });
      return;
    }
    if (c === "exit") {
      apiRef.current.closeDesk();
      return;
    }
    if (!hud.netUp) {
      push("Link DOWN — sesi terputus. Colok ulang kabel dulu.", "err");
      setTerm({ ...t, lines });
      return;
    }
    if (c === "/interface print" || c === "interface print") {
      push("#  NAME           TYPE   STATUS", "dim");
      push("0  ether1         ether  up (uplink OLT)", "");
      push("1  ether2         ether  up (ke PC)", "");
      if (t.step >= 1 || t.done) push("2  vlan10-staff   vlan   up (id 10)", "ok");
      setTerm({ ...t, lines });
      return;
    }
    if (c === "/ip address print" || c === "ip address print") {
      push("#  ADDRESS           INTERFACE", "dim");
      push("0  192.168.88.1/24   ether1", "");
      if (t.step >= 2 || t.done) push("1  192.168.10.1/24   vlan10-staff", "ok");
      else push("(belum ada IP di VLAN — kerjakan tugas 2)", "dim");
      setTerm({ ...t, lines });
      return;
    }
    if (t.done) {
      push("Misi selesai ✓ Coba '/interface print' atau 'exit'.", "dim");
      setTerm({ ...t, lines });
      return;
    }
    if (t.step === 0) {
      const okVlan =
        c.includes("vlan") && c.includes("add") && /vlan-id\s*=\s*10/.test(c) && c.includes("ether2");
      if (okVlan) {
        push("vlan10-staff dibuat di atas ether2 ✓", "ok");
        push("VLAN = jaringan virtual di atas 1 kabel fisik.", "dim");
        taskLine(1);
        setTerm({ ...t, lines, step: 1 });
      } else {
        push("Belum tepat. Contoh: /interface vlan add name=vlan10-staff vlan-id=10 interface=ether2", "err");
        taskLine(0);
        setTerm({ ...t, lines });
      }
      return;
    }
    if (t.step === 1) {
      const okIp = c.includes("add") && c.includes("192.168.10.1/24") && c.includes("vlan");
      if (okIp) {
        push("Gateway 192.168.10.1/24 aktif di vlan10-staff ✓", "ok");
        taskLine(2);
        setTerm({ ...t, lines, step: 2 });
      } else {
        push("Belum tepat. Contoh: /ip address add address=192.168.10.1/24 interface=vlan10-staff", "err");
        taskLine(1);
        setTerm({ ...t, lines });
      }
      return;
    }
    // step 2: ping
    if (c.startsWith("ping") || c.startsWith("/ping")) {
      if (!c.includes("192.168.10.10")) {
        push("Ping ke 192.168.10.10 (PC Staff).", "err");
        setTerm({ ...t, lines });
        return;
      }
      push("SEQ HOST                                     SIZE TTL TIME", "dim");
      for (let i = 0; i < 4; i++) {
        push(`${i} 192.168.10.10                              56  64  ${(i + 1) % 3}ms`, "");
      }
      push("sent=4 received=4 packet-loss=0%", "ok");
      push("VLAN 10 UP ✓ Staff online via 192.168.10.1. Cek NOC!", "ok");
      setTerm({ ...t, lines, step: 3, done: true });
      apiRef.current.completeVlan();
      return;
    }
    push(`Perintah tak dikenal. Selesaikan: ${VLAN_TASKS[t.step]}`, "err");
    setTerm({ ...t, lines });
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <div ref={mountRef} className="absolute inset-0 cursor-crosshair" />

      {/* daftar tahap kiri */}
      <div className="absolute left-3 top-3 w-72 rounded-lg border border-slate-700/80 bg-slate-950/88 p-3 text-slate-100 backdrop-blur">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-300">
          SOP Fusion Splicing
        </p>
        <div className="mb-2 flex items-center gap-1.5 rounded bg-slate-800/70 px-2 py-1 text-[11px] text-slate-200">
          <span
            className="inline-block h-3 w-3 rounded-full border border-slate-500"
            style={{ backgroundColor: "#facc15" }}
            title="Jaket single-mode"
          />
          <span
            className="inline-block h-3 w-3 rounded-full border border-slate-500"
            style={{ backgroundColor: ACTIVE_FIBER.hex }}
            title={ACTIVE_FIBER.colorId}
          />
          <span>
            Serat: <span className="font-bold">Core {ACTIVE_FIBER.coreNo} {ACTIVE_FIBER.colorId}</span>
            {" • "}
            {ACTIVE_FIBER.kind}
          </span>
        </div>
        <ol className="flex flex-col gap-1">
          {SPLICE_STEPS.map((s, i) => {
            const isDone = hud.doneKey[i] === "1";
            const isNow = i === hud.stepIdx && !hud.complete;
            return (
              <li
                key={s.no}
                className={`flex items-center gap-2 rounded px-2 py-1 text-xs ${
                  isDone
                    ? "bg-emerald-950/70 text-emerald-300"
                    : isNow
                      ? "bg-amber-400 font-bold text-slate-950"
                      : "bg-slate-800/60 text-slate-400"
                }`}
              >
                <span className="font-mono font-bold">{isDone ? "✓" : s.no}</span>
                <span className="flex-1">{s.title}</span>
                <span className="text-[10px] opacity-75">{stationFor(s.station)}</span>
              </li>
            );
          })}
        </ol>
        {step && !hud.complete && (
          <div className="mt-2 rounded-md border border-amber-400/40 bg-slate-900/80 p-2">
            <p className="text-xs font-bold text-amber-300">
              Tahap {step.no}: {step.title}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{step.desc}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-sky-300">Tips: {step.tip}</p>
          </div>
        )}
      </div>

      {/* bilah case lapangan */}
      <div className="absolute left-[44%] top-3 w-[400px] max-w-[92%] -translate-x-1/2 rounded-lg border border-slate-700/80 bg-slate-950/88 px-3 py-1.5 text-slate-100 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-bold text-amber-300">
            Case {hud.caseIdx + 1}/3: {FIELD_CASES[hud.caseIdx]?.title}
          </span>
          <span className={hud.checks[0] === "1" ? "text-emerald-300" : "text-slate-400"}>
            {hud.checks[0] === "1" ? "✓" : "○"} ukur
          </span>
          <span className={hud.checks[1] === "1" ? "text-emerald-300" : "text-slate-400"}>
            {hud.checks[1] === "1" ? "✓" : "○"} repair
          </span>
          <span className={hud.checks[2] === "1" ? "text-emerald-300" : "text-slate-400"}>
            {hud.checks[2] === "1" ? "✓" : "○"} verifikasi
          </span>
          <span className="text-slate-400">Selesai: {hud.closed}</span>
          <button
            onClick={() => apiRef.current.nextCase()}
            className="rounded bg-slate-700 px-2 py-0.5 font-bold text-slate-100 hover:bg-slate-600"
            title="Ganti case (N)"
          >
            Case baru (N)
          </button>
        </div>
        <p className="mt-0.5 max-w-xl truncate text-[11px] text-slate-400" title={FIELD_CASES[hud.caseIdx]?.desc}>
          {FIELD_CASES[hud.caseIdx]?.diagnoseHint}
        </p>
      </div>

      {/* tombol kanan atas */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
        <div className="flex gap-2">
        <button
          onClick={() => apiRef.current.togglePov()}
          className="rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          title="Ganti sudut pandang (V)"
        >
          {hud.pov === "third" ? "👁 Third (V)" : "👁 First (V)"}
        </button>
        <button
          onClick={() => apiRef.current.toggleMute()}
          className="rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          title="Suara (M)"
        >
          {hud.muted ? "🔇" : "🔊"}
        </button>
        <button
          onClick={() => apiRef.current.toggleTime()}
          className="rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          title="Siang / malam (T)"
        >
          {hud.night ? "🌙 Malam" : "☀️ Siang"}
        </button>
        <button
          onClick={() => apiRef.current.toggleRain()}
          className="rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          title="Cerah / hujan (C)"
        >
          {hud.rain ? "🌧 Hujan" : "🌤 Cerah"}
        </button>
        <button
          onClick={() => setShowHelp((v) => !v)}
          className="rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          title="Bantuan"
        >
          ?
        </button>
        <button
          onClick={() => apiRef.current.reset()}
          className="rounded-md border border-red-800 bg-red-950/90 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900"
          title="Ulangi dari awal (R)"
        >
          ↺ Ulangi
        </button>
        </div>
        <button
          onClick={() => setShowCal((v) => !v)}
          className="rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          title="Kalender (H)"
        >
          📅 {hud.clock}
        </button>
      </div>

      {/* panel bantuan */}
      {showHelp && (
        <div className="absolute right-3 top-24 w-64 rounded-lg border border-slate-700/80 bg-slate-950/95 p-3 text-xs leading-relaxed text-slate-200 backdrop-blur">
          <p className="mb-1 font-bold text-amber-300">Kontrol</p>
          <ul className="flex flex-col gap-0.5 font-mono">
            <li>W A S D — jalan</li>
            <li>Shift — lari</li>
            <li>Mouse — lihat sekitar</li>
            <li>E — ambil / kerjakan / colok-cabut / terminal</li>
            <li>F — VFL / OPM / LAN tester</li>
            <li>G — ganti dropcore baru (case 1)</li>
            <li>N — case lapangan berikutnya</li>
            <li>Q — simpan alat</li>
            <li>X — duduk / berdiri (kursi PC/office, sofa, beanbag)</li>
            <li>T — lompat siang / malam</li>
            <li>C — cerah / hujan</li>
            <li>H — kalender</li>
            <li>Esc — tutup PC / dialog / berdiri</li>
            <li>V — third / first person</li>
            <li>R — ulangi simulasi</li>
            <li>M — suara on/off</li>
          </ul>
          <p className="mt-2 text-slate-400">
            Opsional: ambil VFL laser / OPM di kereta oranye, bawa ke rak, splicer, atau ODP,
            lalu tekan F untuk troubleshoot.
          </p>
          <p className="mt-2 text-slate-400">
            Jaringan: ambil kabel di rak alat server, colok PC → panel patch → switch (ether2),
            uji dengan LAN tester, lalu duduk (X) dan gunakan PC: Terminal + Notes.
          </p>
          <p className="mt-2 text-slate-400">
            Distrik: lewat Gerbang Distrik di selatan lapangan menuju jalan raya + perempatan,
            gedung tinggi, balai warga (ruang istirahat, chill, gym), dan kaki lima. Atur
            siang/malam (T) dan hujan (C).
          </p>
          <p className="mt-2 text-slate-400">
            Warga: dekati warga lalu tekan E untuk bicara. Ada yang lapor gangguan rumahnya —
            ambil case-nya, lalu masuk ke rumah tersebut untuk memeriksa ONT dan laporan warga.
          </p>
          <p className="mt-2 text-slate-400">
            Aneks lab (pintu barat): ruang chill (beanbag), ruang sofa + TV lab, dan ruang
            office. Duduk di PC office (X) untuk membuka Daily Task & Notes.
          </p>
          <p className="mt-2 text-slate-400">
            Jalan: depan lab kini pertigaan — mobil bisa belok ke kota. Pejalan kaki lewat
            trotoar & zebra cross, lalu susuri jalur abu-abu dari lab sampai kota.
          </p>
          <p className="mt-2 text-slate-400">
            Di layar sentuh: joystick kiri untuk jalan, geser kanan untuk melihat, tombol E untuk
            aksi.
          </p>
        </div>
      )}

      {/* kalender */}
      {showCal && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/60">
          <div className="w-80 rounded-xl border border-slate-600 bg-slate-950 p-4 text-slate-100">
            <p className="text-sm font-bold text-amber-300">📅 Kalender FiberLab</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {hud.clock} • 1 detik nyata = 1 menit
            </p>
            <div className="mt-3 grid grid-cols-7 gap-1">
              {DAY_NAMES.map((d) => {
                const today = hud.clock.startsWith(d);
                return (
                  <div
                    key={d}
                    className={`rounded px-1 py-2 text-center text-[11px] font-bold ${
                      today ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {d.slice(0, 3)}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              Malam hari pukul 18:00–06:00 (lampu otomatis menyala). Tekan T untuk lompat
              siang/malam, H atau Esc untuk menutup.
            </p>
            <button
              onClick={() => setShowCal(false)}
              className="mt-3 w-full rounded-md bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* dialog warga */}
      {talk && (
        <div className="absolute bottom-28 left-1/2 w-[520px] max-w-[94%] -translate-x-1/2 rounded-lg border border-sky-400/60 bg-slate-950/95 p-3 backdrop-blur">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-sky-300">💬 {talk.name}</p>
            <p className="text-[11px] text-slate-400">
              {talk.idx + 1}/{talk.total}
            </p>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-slate-100">{talk.text}</p>
          <div className="mt-2 flex gap-2">
            {talk.action ? (
              <>
                <button
                  onClick={() => {
                    if (talkCaseIdx !== null) apiRef.current.takeCase(talkCaseIdx);
                  }}
                  className="rounded-md bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  📋 {talk.action.label} (E)
                </button>
                <button
                  onClick={() => apiRef.current.talkClose()}
                  className="rounded-md bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
                >
                  Nanti saja (Esc)
                </button>
              </>
            ) : talk.idx < talk.total - 1 ? (
              <button
                onClick={() => apiRef.current.talkAdvance()}
                className="rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-sky-50 hover:bg-sky-600"
              >
                Lanjut (E)
              </button>
            ) : (
              <button
                onClick={() => apiRef.current.talkClose()}
                className="rounded-md bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
              >
                Tutup (Esc)
              </button>
            )}
          </div>
        </div>
      )}

      {/* genggaman */}
      <div className="absolute bottom-3 left-3 rounded-md border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-xs text-slate-200 backdrop-blur">
        <span className="text-slate-400">Di tangan: </span>
        <span className="font-bold text-sky-300">{hud.held}</span>
      </div>

      {/* hasil ukur troubleshoot */}
      {hud.readout && (
        <div
          className={`absolute bottom-3 right-3 max-w-80 rounded-md border px-3 py-1.5 text-xs backdrop-blur ${
            hud.readoutOk
              ? "border-emerald-500/60 bg-emerald-950/85 text-emerald-200"
              : "border-red-500/60 bg-red-950/85 text-red-200"
          }`}
        >
          <span className="font-bold">{hud.readoutOk ? "✓ " : "✗ "}</span>
          {hud.readout}
        </div>
      )}

      {/* prompt bawah tengah */}
      <div className="pointer-events-none absolute bottom-6 left-1/2 w-max max-w-[92%] -translate-x-1/2 text-center">
        <div
          className={`rounded-lg border px-4 py-2 text-sm font-semibold backdrop-blur ${
            hud.canAct
              ? "border-amber-300 bg-amber-400/95 text-slate-950"
              : "border-slate-600 bg-slate-950/85 text-slate-200"
          }`}
        >
          {hud.working ? (
            <span className="flex items-center gap-3">
              {hud.prompt}
              <span className="inline-block h-2.5 w-36 overflow-hidden rounded bg-slate-700">
                <span
                  className="block h-full bg-emerald-400 transition-[width]"
                  style={{ width: `${Math.round(hud.progress * 100)}%` }}
                />
              </span>
            </span>
          ) : hud.isTouch ? (
            hud.prompt.replace("Tekan E — ", "")
          ) : (
            hud.prompt
          )}
        </div>
        {!hud.locked && !hud.isTouch && !hud.working && (
          <p className="mt-1.5 text-xs text-slate-300">
            Klik layar untuk mengunci mouse (klik lagi / Esc untuk lepas)
          </p>
        )}
      </div>

      {/* desktop PC (FiberOS): Terminal + Daily Task + Notes */}
      {desk.open && (
        <div className="absolute bottom-24 left-1/2 w-[600px] max-w-[96%] -translate-x-1/2 rounded-lg border border-slate-600 bg-slate-900 shadow-2xl">
          <div className="flex items-center justify-between rounded-t-lg bg-slate-800 px-3 py-1.5">
            <p className="text-xs font-bold text-slate-100">
              {desk.source === "office" ? "FiberOS — PC Office" : "FiberOS — PC Teknisi"}{" "}
              {desk.source === "office" ? (
                <span className="text-sky-300">(standalone)</span>
              ) : (
                <span className={hud.netUp ? "text-emerald-300" : "text-red-300"}>
                  ({hud.netUp ? "link UP" : "link DOWN"})
                </span>
              )}
            </p>
            <button
              onClick={() => apiRef.current.closeDesk()}
              className="rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
            >
              Tutup (Esc)
            </button>
          </div>
          {desk.app === null && (
            <div className="flex gap-3 p-4">
              <button
                onClick={() => setDesk({ open: true, app: "terminal", source: desk.source })}
                disabled={!hud.netUp || desk.source === "office"}
                className="flex-1 rounded-md border border-emerald-700 bg-emerald-950 px-3 py-3 text-left hover:bg-emerald-900 disabled:opacity-40"
              >
                <p className="text-sm font-bold text-emerald-200">Terminal</p>
                <p className="mt-0.5 text-[11px] text-emerald-400">
                  {desk.source === "office"
                    ? "Hanya di PC Teknisi"
                    : hud.netUp
                      ? "Konfigurasi MikroTik (VLAN)"
                      : "Butuh link UP dulu"}
                </p>
              </button>
              <button
                onClick={() => setDesk({ open: true, app: "task", source: desk.source })}
                className="flex-1 rounded-md border border-sky-700 bg-sky-950 px-3 py-3 text-left hover:bg-sky-900"
              >
                <p className="text-sm font-bold text-sky-200">Daily Task</p>
                <p className="mt-0.5 text-[11px] text-sky-400">
                  {tasks.filter((t) => !t.done).length} tugas terbuka
                </p>
              </button>
              <button
                onClick={() => setDesk({ open: true, app: "notes", source: desk.source })}
                className="flex-1 rounded-md border border-amber-700 bg-amber-950 px-3 py-3 text-left hover:bg-amber-900"
              >
                <p className="text-sm font-bold text-amber-200">Notes</p>
                <p className="mt-0.5 text-[11px] text-amber-400">Catatan teknisi (tersimpan)</p>
              </button>
            </div>
          )}
          {desk.app === "terminal" && (
            <div className="border-b border-slate-700">
              <p className="bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-300">
                Terminal MikroTik — {hud.netUp ? "terhubung (ether2)" : "TERPUTUS"}
              </p>
              <ol className="flex flex-col gap-0.5 border-b border-slate-800 px-3 py-1.5 text-[11px]">
            {VLAN_TASKS.map((task, i) => {
              const isDone = term.done || i < term.step;
              const isNow = !term.done && i === term.step;
              return (
                <li
                  key={task}
                  className={isDone ? "text-emerald-300" : isNow ? "text-amber-300" : "text-slate-500"}
                >
                  {isDone ? "✓" : isNow ? "▶" : "○"} {task}
                </li>
              );
            })}
          </ol>
          {!hud.netUp && (
            <p className="bg-red-950/80 px-3 py-1 text-xs text-red-200">
              Link DOWN — colok ulang rantai PC → panel → switch.
            </p>
          )}
          <div ref={termBoxRef} className="max-h-52 overflow-y-auto p-3 font-mono text-xs leading-relaxed">
            {term.lines.map((l, i) => (
              <p
                key={i}
                className={
                  l.cls === "cmd"
                    ? "text-sky-300"
                    : l.cls === "ok"
                      ? "text-emerald-300"
                      : l.cls === "err"
                        ? "text-red-300"
                        : l.cls === "dim"
                          ? "text-slate-500"
                          : "text-slate-200"
                }
              >
                {l.text}
              </p>
            ))}
          </div>
          <div className="flex items-center gap-2 border-t border-slate-800 px-3 py-2">
            <span className="font-mono text-xs text-emerald-400">&gt;</span>
            <input
              id="term-input"
              value={termInput}
              onChange={(e) => setTermInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") termSubmit(termInput);
              }}
              disabled={!hud.netUp}
              autoFocus
              placeholder="ketik perintah…"
              className="flex-1 bg-transparent font-mono text-xs text-slate-100 outline-none placeholder:text-slate-600 disabled:text-slate-600"
            />
            <button
              onClick={() => termSubmit(termInput)}
              disabled={!hud.netUp}
              className="rounded bg-emerald-700 px-2 py-0.5 text-xs font-bold text-emerald-50 hover:bg-emerald-600 disabled:opacity-40"
            >
              Kirim
            </button>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-slate-800 px-3 py-2">
            <span className="text-[11px] text-slate-400">Cabut (tangan kosong):</span>
            <button
              onClick={() => apiRef.current.unplugNet("pc")}
              className="rounded bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-slate-100 hover:bg-slate-600"
            >
              Ujung PC
            </button>
            <button
              onClick={() => apiRef.current.unplugNet("panel")}
              className="rounded bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-slate-100 hover:bg-slate-600"
            >
              Panel
            </button>
            <button
              onClick={() => apiRef.current.unplugNet("sw")}
              className="rounded bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-slate-100 hover:bg-slate-600"
            >
              Switch
            </button>
          </div>
            </div>
          )}
          {desk.app === "notes" && (
            <div className="border-b border-slate-700 p-3">
              <p className="mb-1.5 text-xs font-bold text-amber-200">
                Notes — tersimpan otomatis di browser
              </p>
              <textarea
                id="notes-area"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={8}
                placeholder="Catat hasil ukur OPM, IP, VLAN, jadwal kunjungan…"
                className="w-full rounded-md border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-100 outline-none placeholder:text-slate-600"
              />
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">{notes.length} karakter</span>
                <button
                  onClick={() => setNotes("")}
                  className="rounded bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-slate-100 hover:bg-slate-600"
                >
                  Hapus
                </button>
              </div>
            </div>
          )}
          {desk.app === "task" && (
            <div className="border-b border-slate-700 p-3">
              <p className="mb-1.5 text-xs font-bold text-sky-200">
                Daily Task — tersimpan otomatis di browser
              </p>
              <div className="flex gap-2">
                <input
                  id="task-input"
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addTask();
                  }}
                  placeholder="Tugas baru… mis. Ukur OPM Rumah C"
                  className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none placeholder:text-slate-600"
                />
                <button
                  onClick={addTask}
                  className="rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-sky-50 hover:bg-sky-600"
                >
                  Tambah
                </button>
              </div>
              <ul className="mt-2 flex max-h-44 flex-col gap-1 overflow-y-auto">
                {tasks.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center gap-2 rounded bg-slate-800/70 px-2 py-1 text-xs"
                  >
                    <button
                      onClick={() =>
                        setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                      }
                      className={t.done ? "text-emerald-300" : "text-slate-400"}
                      title={t.done ? "Tandai belum selesai" : "Tandai selesai"}
                    >
                      {t.done ? "☑" : "☐"}
                    </button>
                    <span
                      className={`flex-1 ${t.done ? "text-slate-500 line-through" : "text-slate-100"}`}
                    >
                      {t.text}
                    </span>
                    <span className="text-[10px] text-slate-500">{t.when}</span>
                    <button
                      onClick={() => setTasks((ts) => ts.filter((x) => x.id !== t.id))}
                      className="text-slate-500 hover:text-red-300"
                      title="Hapus"
                    >
                      ✕
                    </button>
                  </li>
                ))}
                {tasks.length === 0 && (
                  <li className="text-xs text-slate-500">Belum ada tugas. Tambahkan di atas.</li>
                )}
              </ul>
              <p className="mt-1.5 text-[11px] text-slate-400">
                {tasks.filter((t) => t.done).length}/{tasks.length} selesai
              </p>
            </div>
          )}
          <div className="flex items-center gap-2 px-3 py-2">
            <button
              onClick={() => setDesk({ open: true, app: "terminal", source: desk.source })}
              disabled={!hud.netUp || desk.source === "office"}
              className={`rounded px-2 py-0.5 text-xs font-bold ${
                desk.app === "terminal"
                  ? "bg-emerald-700 text-emerald-50"
                  : "bg-slate-700 text-slate-100 hover:bg-slate-600"
              } disabled:opacity-40`}
            >
              Terminal
            </button>
            <button
              onClick={() => setDesk({ open: true, app: "task", source: desk.source })}
              className={`rounded px-2 py-0.5 text-xs font-bold ${
                desk.app === "task"
                  ? "bg-sky-600 text-sky-50"
                  : "bg-slate-700 text-slate-100 hover:bg-slate-600"
              }`}
            >
              Daily Task
            </button>
            <button
              onClick={() => setDesk({ open: true, app: "notes", source: desk.source })}
              className={`rounded px-2 py-0.5 text-xs font-bold ${
                desk.app === "notes"
                  ? "bg-amber-600 text-amber-50"
                  : "bg-slate-700 text-slate-100 hover:bg-slate-600"
              }`}
            >
              Notes
            </button>
            {hud.sitting && (
              <button
                onClick={() => apiRef.current.sitToggle()}
                className="ml-auto rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
              >
                Berdiri (X)
              </button>
            )}
          </div>
        </div>
      )}

      {/* papan sticky note office */}
      {stickyOpen && (
        <div className="absolute bottom-24 left-1/2 w-[560px] max-w-[96%] -translate-x-1/2 rounded-lg border border-slate-600 bg-slate-900 shadow-2xl">
          <div className="flex items-center justify-between rounded-t-lg bg-slate-800 px-3 py-1.5">
            <p className="text-xs font-bold text-slate-100">
              Papan Sticky Note <span className="text-amber-300">(tersimpan otomatis)</span>
            </p>
            <button
              onClick={() => apiRef.current.closeSticky()}
              className="rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
            >
              Tutup (Esc)
            </button>
          </div>
          <div className="px-3 py-2">
            <div className="flex items-center gap-2">
              {STICKY_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setStickyColor(c)}
                  style={{ background: c }}
                  aria-label={`warna ${c}`}
                  className={`h-6 w-6 shrink-0 rounded ${stickyColor === c ? "ring-2 ring-white" : "ring-1 ring-slate-500"}`}
                />
              ))}
              <input
                value={stickyInput}
                onChange={(e) => setStickyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addSticky();
                }}
                placeholder="Catatan baru… mis. Ingat bawa OPM"
                maxLength={80}
                className="ml-1 min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
              />
              <button
                onClick={addSticky}
                className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-amber-50 hover:bg-amber-500"
              >
                Tempel
              </button>
            </div>
            <ul className="mt-2 flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {stickies.map((s) => (
                <li
                  key={s.id}
                  style={{ background: s.color }}
                  className="flex w-[31%] items-start justify-between gap-1 rounded p-1.5 text-[11px] font-semibold leading-tight text-slate-900"
                >
                  <span className="break-words">{s.text}</span>
                  <button
                    onClick={() => delSticky(s.id)}
                    aria-label="hapus catatan"
                    className="shrink-0 rounded bg-black/20 px-1 text-[10px] font-bold hover:bg-black/40"
                  >
                    ×
                  </button>
                </li>
              ))}
              {stickies.length === 0 && (
                <li className="text-xs text-slate-500">Belum ada catatan. Tulis di atas lalu Tempel.</li>
              )}
            </ul>
            <p className="mt-1.5 text-[11px] text-slate-400">{stickies.length}/12 tampil di papan 3D</p>
          </div>
        </div>
      )}

      {/* panel crimping kabel LAN */}
      {crimp.open && (
        <div className="absolute bottom-24 left-1/2 w-[600px] max-w-[96%] -translate-x-1/2 rounded-lg border border-slate-600 bg-slate-900 shadow-2xl">
          <div className="flex items-center justify-between rounded-t-lg bg-slate-800 px-3 py-1.5">
            <p className="text-xs font-bold text-slate-100">
              Meja Crimping <span className="text-amber-300">— susun 8 warna tiap ujung (pin 1–8)</span>
            </p>
            <button
              onClick={() => apiRef.current.closeCrimp()}
              className="rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-slate-100 hover:bg-slate-600"
            >
              Tutup (Esc)
            </button>
          </div>
          <div className="max-h-[52vh] overflow-y-auto px-3 py-2">
            <div className="flex gap-2">
              <button
                onClick={() => setCrimp((c) => ({ ...c, mode: "straight", msg: "", pass: null, leds: [] }))}
                className={`flex-1 rounded-md px-2 py-1.5 text-xs font-bold ${crimp.mode === "straight" ? "bg-amber-600 text-amber-50" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
              >
                Straight — PC ke switch
              </button>
              <button
                onClick={() => setCrimp((c) => ({ ...c, mode: "cross", msg: "", pass: null, leds: [] }))}
                className={`flex-1 rounded-md px-2 py-1.5 text-xs font-bold ${crimp.mode === "cross" ? "bg-amber-600 text-amber-50" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
              >
                Cross — PC ke PC
              </button>
            </div>
            <div className="mt-2 rounded-md bg-slate-950 p-2 text-[11px] leading-relaxed text-slate-300">
              <p>
                <span className="font-bold text-slate-100">T568B:</span> PO–O–PH–B–PB–H–PC–C
                <span className="text-slate-500"> (Putih-Oranye, Oranye, Putih-Hijau, Biru, Putih-Biru, Hijau, Putih-Coklat, Coklat)</span>
              </p>
              <p>
                <span className="font-bold text-slate-100">T568A:</span> PH–H–PO–B–PB–O–PC–C
                <span className="text-slate-500"> (tukar pasangan oranye ↔ hijau)</span>
              </p>
              <p className="text-slate-400">Straight: A = B (umumnya T568B). Cross: A = T568A, B = T568B.</p>
            </div>
            {(["a", "b"] as const).map((end) => (
              <div key={end} className="mt-2">
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-200">
                    Ujung {end.toUpperCase()}
                    <span className="ml-1 font-normal text-slate-500">— klik slot untuk ganti warna</span>
                  </p>
                  <button
                    onClick={() => shuffleEnd(end)}
                    className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300 hover:bg-slate-700"
                  >
                    Acak {end.toUpperCase()}
                  </button>
                </div>
                <div className="flex gap-1">
                  {(end === "a" ? crimp.a : crimp.b).map((w, i) => (
                    <button
                      key={i}
                      onClick={() => cycleWire(end, i)}
                      title={`Pin ${i + 1}: ${CRIMP_WIRES[w].name}`}
                      style={{ background: wireBg(CRIMP_WIRES[w]) }}
                      className="flex h-11 flex-1 flex-col items-center justify-center rounded text-[10px] font-bold text-slate-900 ring-1 ring-black/40"
                    >
                      <span className="bg-white/70 px-0.5 leading-tight">{i + 1}</span>
                      <span className="bg-white/70 px-0.5 leading-tight">{CRIMP_WIRES[w].short}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => setCrimp((c) => ({ ...c, b: [...c.a], msg: "", pass: null, leds: [] }))}
                className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Salin A → B
              </button>
              <button
                onClick={() => apiRef.current.crimpDo(crimp.mode, crimp.a, crimp.b)}
                className="flex-1 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-amber-50 hover:bg-amber-500"
              >
                Crimp konektor RJ45!
              </button>
            </div>
            {crimp.leds.length === 8 && (
              <div className="mt-2 flex items-center gap-1">
                <span className="mr-1 text-[11px] font-bold text-slate-400">Wiremap:</span>
                {crimp.leds.map((ok, i) => (
                  <span
                    key={i}
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${ok ? "bg-green-500 text-green-950" : "bg-red-500 text-red-50"}`}
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
            )}
            {crimp.msg && (
              <p className={`mt-1.5 text-xs font-semibold ${crimp.pass ? "text-green-400" : crimp.pass === false ? "text-red-400" : "text-slate-300"}`}>
                {crimp.msg}
              </p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">Setelah Crimp: ambil LAN tester di rak, pegang, tekan F di meja ini.</p>
          </div>
        </div>
      )}

      {/* tombol sentuh */}
      {hud.isTouch && (
        <div className="absolute bottom-24 right-4 flex flex-col gap-2">
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              apiRef.current.act();
            }}
            className={`h-16 w-16 rounded-full border-2 text-2xl font-bold ${
              hud.canAct
                ? "border-amber-200 bg-amber-400 text-slate-950"
                : "border-slate-500 bg-slate-800/80 text-slate-300"
            }`}
          >
            E
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              apiRef.current.togglePov();
            }}
            className="h-12 w-16 rounded-full border border-slate-500 bg-slate-800/80 text-xs font-bold text-slate-200"
          >
            POV
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              apiRef.current.fireTool();
            }}
            className="h-12 w-16 rounded-full border border-red-400 bg-red-950/80 text-xs font-bold text-red-200"
          >
            F
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              apiRef.current.replaceLine();
            }}
            className="h-12 w-16 rounded-full border border-amber-400 bg-amber-950/80 text-xs font-bold text-amber-200"
          >
            G
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              apiRef.current.sitToggle();
            }}
            className="h-12 w-16 rounded-full border border-sky-400 bg-sky-950/80 text-xs font-bold text-sky-200"
          >
            X
          </button>
        </div>
      )}
      {hud.isTouch && (
        <div
          ref={joyRef}
          className="absolute bottom-24 left-4 flex h-24 w-24 items-center justify-center rounded-full border border-slate-600 bg-slate-800/40"
        >
          <span className="text-[10px] text-slate-400">JOY</span>
        </div>
      )}

      {/* banner selesai */}
      {hud.complete && !dismissed && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
          <div className="w-96 rounded-xl border border-emerald-400/60 bg-slate-950 p-5 text-center text-slate-100">
            <p className="text-2xl">✓</p>
            <p className="mt-1 text-lg font-bold text-emerald-300">Splicing Berhasil!</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-left font-mono text-xs">
              <div className="rounded bg-slate-800/80 p-2">
                <p className="text-slate-400">Loss sambungan</p>
                <p className="text-base font-bold text-emerald-300">0,02 dB</p>
              </div>
              <div className="rounded bg-slate-800/80 p-2">
                <p className="text-slate-400">Daya terima (ONT)</p>
                <p className="text-base font-bold text-emerald-300">−19,4 dBm</p>
              </div>
              <div className="rounded bg-slate-800/80 p-2">
                <p className="text-slate-400">Lampu LOS</p>
                <p className="text-base font-bold text-emerald-300">● HIJAU</p>
              </div>
              <div className="rounded bg-slate-800/80 p-2">
                <p className="text-slate-400">Status</p>
                <p className="text-base font-bold text-emerald-300">UP ✓</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              8 tahap SOP selesai: kabel tersambung, sleeve menyusut rapi, tray ODP tertata, dan
              pelanggan online.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                onClick={() => setDismissed(true)}
                className="rounded-md border border-slate-500 bg-slate-800 px-5 py-2 text-sm font-bold text-slate-100 hover:bg-slate-700"
              >
                Tutup & Eksplorasi
              </button>
              <button
                onClick={() => apiRef.current.reset()}
                className="rounded-md bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-300"
              >
                ↺ Ulangi Simulasi (R)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
