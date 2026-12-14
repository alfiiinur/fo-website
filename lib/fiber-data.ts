// Data edukasi fiber optik: kode warna, spesifikasi kabel, tahap splicing, topologi.
// Semua teks Bahasa Indonesia.

export interface FiberColor {
  no: number;
  id: string;
  en: string;
  hex: string;
  textDark: boolean;
}

// TIA-598-E, urutan 1..12 lalu berulang dengan penanda gelang untuk 13..24 dst.
export const FIBER_COLORS: FiberColor[] = [
  { no: 1, id: "Biru", en: "Blue", hex: "#2563eb", textDark: false },
  { no: 2, id: "Oranye", en: "Orange", hex: "#f97316", textDark: false },
  { no: 3, id: "Hijau", en: "Green", hex: "#16a34a", textDark: false },
  { no: 4, id: "Cokelat", en: "Brown", hex: "#92400e", textDark: false },
  { no: 5, id: "Abu-abu", en: "Slate", hex: "#64748b", textDark: false },
  { no: 6, id: "Putih", en: "White", hex: "#f1f5f9", textDark: true },
  { no: 7, id: "Merah", en: "Red", hex: "#dc2626", textDark: false },
  { no: 8, id: "Hitam", en: "Black", hex: "#1f2937", textDark: false },
  { no: 9, id: "Kuning", en: "Yellow", hex: "#facc15", textDark: true },
  { no: 10, id: "Ungu", en: "Violet", hex: "#9333ea", textDark: false },
  { no: 11, id: "Pink", en: "Rose", hex: "#f472b6", textDark: true },
  { no: 12, id: "Aqua", en: "Aqua", hex: "#22d3ee", textDark: true },
];

export function fiberColorAt(index1Based: number): FiberColor {
  const i = ((index1Based - 1) % 12 + 12) % 12;
  return FIBER_COLORS[i];
}

/** Label tube untuk kabel multi-tube, mis. tube 1 (core 1-8). */
export function tubeLabel(coreIndex1Based: number, coresPerTube: number): string {
  const tube = Math.floor((coreIndex1Based - 1) / coresPerTube) + 1;
  return `Tube ${tube}`;
}

export interface CableSpec {
  cores: number;
  name: string;
  type: string;
  use: string;
  jacket: string;
  tubes: number;
  coresPerTube: number;
  diameterMm: string;
}

export const CABLE_SPECS: CableSpec[] = [
  {
    cores: 1,
    name: "Dropcore 1 Core",
    type: "Simplex / Drop cable",
    use: "Tarikkan akhir dari ODP/OTP ke rumah pelanggan (ONT).",
    jacket: "LSZH hitam + kawat baja",
    tubes: 1,
    coresPerTube: 1,
    diameterMm: "2,0 × 3,0 (pipih)",
  },
  {
    cores: 4,
    name: "Kabel 4 Core",
    type: "Distribution mini",
    use: "Distribusi pendek antar titik / cadangan rumahan.",
    jacket: "PE hitam anti-UV",
    tubes: 1,
    coresPerTube: 4,
    diameterMm: "± 6",
  },
  {
    cores: 8,
    name: "Kabel 8 Core",
    type: "Distribusi",
    use: "Jalur distribusi ODC → ODP kecil.",
    jacket: "PE hitam + FRP rod",
    tubes: 1,
    coresPerTube: 8,
    diameterMm: "± 8",
  },
  {
    cores: 16,
    name: "Kabel 16 Core",
    type: "Distribusi / Feeder kecil",
    use: "Feeder kecil atau distribusi padat.",
    jacket: "PE hitam + aramid",
    tubes: 2,
    coresPerTube: 8,
    diameterMm: "± 10",
  },
  {
    cores: 32,
    name: "Kabel 32 Core",
    type: "Feeder",
    use: "Jalur feeder OLT → ODC (kapasitas besar).",
    jacket: "PE ganda + anti-rodent",
    tubes: 4,
    coresPerTube: 8,
    diameterMm: "± 13",
  },
];

export interface CableLayer {
  id: string;
  name: string;
  material: string;
  desc: string;
}

export const CABLE_LAYERS: CableLayer[] = [
  {
    id: "core",
    name: "Core (inti)",
    material: "Kaca silica murni",
    desc: "Jalur cahaya. Single-mode ±9 µm — cahaya merambat lurus (satu mode).",
  },
  {
    id: "cladding",
    name: "Cladding",
    material: "Kaca indeks bias lebih rendah",
    desc: "Menjebak cahaya di core lewat pemantulan total (125 µm).",
  },
  {
    id: "coating",
    name: "Coating",
    material: "Akrilat berwarna",
    desc: "Pelindung lentur 250 µm sekaligus penanda warna core 1–12.",
  },
  {
    id: "tube",
    name: "Buffer tube",
    material: "PBT berisi gel",
    desc: "Rumah longgar serat (loose tube) — serat bebas bergerak saat kabel menekuk.",
  },
  {
    id: "strength",
    name: "Strength member",
    material: "Aramid / FRP rod",
    desc: "Menahan tarikan saat penarikan kabel supaya serat tidak melar.",
  },
  {
    id: "jacket",
    name: "Outer jacket",
    material: "Polyethylene hitam",
    desc: "Pelindung luar dari UV, air, dan gesekan saat instalasi.",
  },
];

// ---------------------------------------------------------------------------
// Tahap splicing (fusion splice). Disinkronkan dengan Lab Splicing 3D.
// ---------------------------------------------------------------------------

export type StationId =
  | "rak"
  | "strip"
  | "clean"
  | "cleave"
  | "sleeve"
  | "splicer"
  | "heater"
  | "tray"
  | "cart"
  | "toolbox"
  | "oltRack"
  | "mtRack"
  | "odfRack"
  | "odc"
  | "odp1"
  | "odp2"
  | "closure"
  | "houseA"
  | "houseB"
  | "houseC"
  | "houseD"
  | "netrack"
  | "pc"
  | "patchpanel"
  | "sofa"
  | "tv"
  | "pingpong"
  | "dingdong"
  | "gym"
  | "stall"
  | "officePc"
  | "beanbag"
  | "sofaLab"
  | "tvLab"
  | "stickyBoard"
  | "crimpDesk";

export type ToolId =
  | "kabel"
  | "stripper"
  | "wipe"
  | "cleaver"
  | "sleeve"
  | "vfl"
  | "opm"
  | "lancable"
  | "patchcord"
  | "lantester";

export interface SpliceStep {
  no: number;
  station: StationId;
  needTool: ToolId | null; // alat yang harus dipegang
  takeTool: ToolId | null; // alat yang diambil pada tahap ini (di stasiunnya)
  title: string;
  action: string; // teks tombol E
  desc: string;
  tip: string;
  seconds: number; // durasi animasi kerja
}

export const SPLICE_STEPS: SpliceStep[] = [
  {
    no: 1,
    station: "rak",
    needTool: null,
    takeTool: "kabel",
    title: "Siapkan kabel",
    action: "Ambil kabel dropcore",
    desc: "Ambil satu kabel dropcore SINGLE-MODE (jaket kuning, core 1 biru) dari rak dan bawa ke meja kerja. Periksa jaket tidak retak atau tertekuk tajam.",
    tip: "Kuning = single-mode (jarak jauh). Biru/aqua = multi-mode (jarak pendek). Jangan tertukar!",
    seconds: 1.2,
  },
  {
    no: 2,
    station: "strip",
    needTool: "kabel",
    takeTool: "stripper",
    title: "Kupas coating (stripping)",
    action: "Kupas coating",
    desc: "Jepit serat dengan stripper dan tarik pelan untuk mengupas coating akrilat ±3 cm hingga kaca telanjang terlihat.",
    tip: "Jangan sampai menggores kaca — goresan bikin serat mudah patah.",
    seconds: 2.6,
  },
  {
    no: 3,
    station: "clean",
    needTool: "kabel",
    takeTool: "wipe",
    title: "Bersihkan serat",
    action: "Bersihkan dengan alkohol",
    desc: "Usap kaca telanjang sekali tarik dengan tisu alkohol 99%. Debu sekecil apa pun bisa menggagalkan sambungan.",
    tip: "Sekali usap, satu arah — jangan bolak-balik.",
    seconds: 2.4,
  },
  {
    no: 4,
    station: "cleave",
    needTool: "kabel",
    takeTool: "cleaver",
    title: "Potong presisi (cleaving)",
    action: "Potong dengan cleaver",
    desc: "Jepit serat di cleaver lalu tekan bilah untuk memotong rata 90°. Hasil potongan menentukan kualitas sambungan.",
    tip: "Sudut potong ideal 90° ±1°. Serat patah = ulangi dari kupas.",
    seconds: 2.6,
  },
  {
    no: 5,
    station: "sleeve",
    needTool: "kabel",
    takeTool: "sleeve",
    title: "Pasang protection sleeve",
    action: "Selongsongkan sleeve",
    desc: "Masukkan protection sleeve ke salah satu sisi serat SEBELUM splicing — kalau lupa, sambungan harus diputus lagi.",
    tip: "Urutan paling sering dilupakan teknisi pemula!",
    seconds: 2.0,
  },
  {
    no: 6,
    station: "splicer",
    needTool: "kabel",
    takeTool: null,
    title: "Fusion splicing",
    action: "Jalankan fusion splicer",
    desc: "Sejajarkan kedua ujung serat di V-groove, tutup lid, lalu jalankan. Busur listrik melelehkan dan menyatukan kaca.",
    tip: "Target redaman sambungan ≤ 0,05 dB untuk single-mode.",
    seconds: 4.2,
  },
  {
    no: 7,
    station: "heater",
    needTool: "kabel",
    takeTool: null,
    title: "Heat shrink",
    action: "Panaskan sleeve",
    desc: "Geser sleeve menutupi titik sambungan lalu masukkan ke heater. Sleeve menyusut dan melindungi sambungan rapuh.",
    tip: "Tunggu dingin sebelum ditekuk — kaca panas sangat rapuh.",
    seconds: 3.2,
  },
  {
    no: 8,
    station: "tray",
    needTool: "kabel",
    takeTool: null,
    title: "Rapikan & uji",
    action: "Susun ke tray & uji",
    desc: "Lingkarkan kelebihan serat di splice tray ODP dengan radius aman. Alur di dalam ODP: splice tray → splitter 1:8 → adapter SC → ONT. Tutup kaset, lalu uji — lampu LOS harus hijau.",
    tip: "Ukur dengan OPM: daya terima ideal −14 s.d. −25 dBm.",
    seconds: 2.8,
  },
];

export const STATION_NAMES: Record<StationId, string> = {
  rak: "Rak kabel",
  strip: "Area stripping",
  clean: "Area cleaning",
  cleave: "Cleaver",
  sleeve: "Sleeve",
  splicer: "Fusion splicer",
  heater: "Heater",
  tray: "ODP / splice tray",
  cart: "Kereta troubleshoot",
  toolbox: "Kotak alat lapangan",
  oltRack: "Rak OLT",
  mtRack: "Rak MikroTik",
  odfRack: "Rak ODF",
  odc: "ODC",
  odp1: "ODP-1",
  odp2: "ODP-2",
  closure: "Joint Closure MM",
  houseA: "Rumah A (ONT-A)",
  houseB: "Rumah B (ONT-B)",
  houseC: "Rumah C (ONT-C)",
  houseD: "Rumah D (ONT-D)",
  netrack: "Rak alat jaringan",
  pc: "PC Teknisi",
  patchpanel: "Panel patch",
  sofa: "Sofa istirahat",
  tv: "TV ruang istirahat",
  pingpong: "Meja tenis meja",
  dingdong: "Meja dingdong",
  gym: "Area gym",
  stall: "Kaki lima",
  officePc: "PC Office",
  beanbag: "Beanbag chill",
  sofaLab: "Sofa lab",
  tvLab: "TV lab",
  stickyBoard: "Papan sticky note",
  crimpDesk: "Meja crimping",
};

export const TOOL_NAMES: Record<ToolId, string> = {
  kabel: "Kabel dropcore",
  stripper: "Stripper",
  wipe: "Tisu alkohol",
  cleaver: "Cleaver",
  sleeve: "Protection sleeve",
  vfl: "VFL laser merah",
  opm: "Power meter (OPM)",
  lancable: "Kabel LAN UTP",
  patchcord: "Patch cord",
  lantester: "LAN tester",
};

/** Serat yang sedang dikerjakan di semua stasiun meja (konsisten di tiap tahap). */
export const ACTIVE_FIBER = {
  coreNo: 1,
  colorId: "Biru",
  hex: "#2563eb",
  kind: "Single-mode OS2",
};

// ---------------------------------------------------------------------------
// Case gangguan lapangan: diagnosis (VFL/OPM) → repair → verifikasi.
// ---------------------------------------------------------------------------

export interface FieldCase {
  id: string;
  title: string;
  client: string;
  desc: string;
  /** Titik ukur untuk diagnosis & verifikasi. */
  checkpoint: StationId;
  /** Titik repair (E = splice ulang). */
  repairAt: StationId;
  /** Ganti baru (G) tersedia? */
  replaceable: boolean;
  diagnoseHint: string;
}

export const FIELD_CASES: FieldCase[] = [
  {
    id: "drop-putus",
    title: "Internet mati total — ONT-C",
    client: "Rumah C",
    desc: "Pelanggan lapor internet mati sejak pagi. Lampu LOS di ONT-C merah.",
    checkpoint: "houseC",
    repairAt: "odp2",
    replaceable: true,
    diagnoseHint: "Ukur OPM di Rumah C, lalu tembak VFL dari ODP-2.",
  },
  {
    id: "odp-loss",
    title: "Redaman tinggi — ODP-2",
    client: "Area ODP-2",
    desc: "Semua pelanggan di ODP-2 lemot. Indikasi splice uplink jelek di tray ODP-2.",
    checkpoint: "odp2",
    repairAt: "odp2",
    replaceable: false,
    diagnoseHint: "Ukur OPM di ODP-2 (batas aman −28 dBm), tembak VFL.",
  },
  {
    id: "mm-core",
    title: "Kantor putus-putus — MM Core 3",
    client: "Kantor (MM 4-core)",
    desc: "Jaringan kantor naik-turun. Kabel MM 4-core, satu core putus di joint closure.",
    checkpoint: "closure",
    repairAt: "closure",
    replaceable: false,
    diagnoseHint: "Ukur OPM per-core di Joint Closure, tembak VFL.",
  },
];

/** Nilai ukur OPM per case (sebelum repair). */
export const OPM_BAD: Record<string, Record<string, string>> = {
  "drop-putus": { houseC: "−40,0 dBm ✗ PUTUS" },
  "odp-loss": { odp2: "−29,6 dBm ✗ MARGINAL" },
  "mm-core": {
    closure:
      "Core1 −18,2 ✓ • Core2 −18,7 ✓ • Core3 −40,0 ✗ PUTUS • Core4 −18,5 ✓",
  },
};

export const OPM_GOOD: Record<string, string> = {
  houseA: "−19,1 dBm ✓",
  houseB: "−19,6 dBm ✓",
  houseC: "−19,4 dBm ✓",
  houseD: "−20,1 dBm ✓",
  odp1: "−18,8 dBm ✓",
  odp2: "−19,2 dBm ✓",
  odc: "−17,9 dBm ✓",
  closure: "Core1 −18,2 ✓ • Core2 −18,7 ✓ • Core3 −18,4 ✓ • Core4 −18,5 ✓",
};

// ---------------------------------------------------------------------------
// Topologi
// ---------------------------------------------------------------------------

export type TopologyId = "ftth" | "ptp" | "ring";

export interface TopologyInfo {
  id: TopologyId;
  name: string;
  desc: string;
  pros: string;
  ratio: string;
}

export const TOPOLOGIES: TopologyInfo[] = [
  {
    id: "ftth",
    name: "FTTH / PON",
    desc: "Satu port OLT dibagi ke banyak pelanggan lewat splitter pasif (ODC → ODP). Paling umum untuk internet rumah.",
    pros: "Murah per pelanggan, hemat core, tanpa listrik di splitter.",
    ratio: "Split hingga 1:64",
  },
  {
    id: "ptp",
    name: "Point-to-Point",
    desc: "Setiap pelanggan punya serat dedicated dari sentral. Umum untuk gedung, BTS, dan korporat.",
    pros: "Bandwidth penuh per pelanggan, isolasi gangguan total.",
    ratio: "1 core : 1 pelanggan",
  },
  {
    id: "ring",
    name: "Ring Metro",
    desc: "Node metro saling terhubung melingkar — jika satu sisi putus, trafik memutar lewat sisi lain.",
    pros: "Redundan otomatis (proteksi < 50 ms).",
    ratio: "2 arah proteksi",
  },
];

export interface TopoNodeInfo {
  id: string;
  name: string;
  role: string;
  desc: string;
}

export const TOPO_NODES: TopoNodeInfo[] = [
  {
    id: "olt",
    name: "OLT",
    role: "Optical Line Terminal — sentral",
    desc: "Perangkat aktif di sentral yang mengubah sinyal elektrik menjadi cahaya dan mengatur seluruh pelanggan PON.",
  },
  {
    id: "odc",
    name: "ODC",
    role: "Optical Distribution Cabinet — kabinet jalan",
    desc: "Titik splitter pertama (biasanya 1:4). Kabel feeder besar dipecah ke beberapa jalur distribusi.",
  },
  {
    id: "odp",
    name: "ODP",
    role: "Optical Distribution Point — tiang / fasad",
    desc: "Titik splitter kedua (mis. 1:8) sekaligus tempat splicing dan terminasi sebelum ke rumah.",
  },
  {
    id: "ont",
    name: "ONT",
    role: "Optical Network Terminal — rumah pelanggan",
    desc: "Modem optik di rumah: mengubah cahaya menjadi WiFi/LAN. Lampu LOS merah = jalur putus.",
  },
  {
    id: "splitter",
    name: "Splitter",
    role: "Pembagi cahaya pasif (PLC)",
    desc: "Membagi satu berkas cahaya ke banyak cabang tanpa listrik. Tiap pembagian menambah redaman ±3 dB.",
  },
];
