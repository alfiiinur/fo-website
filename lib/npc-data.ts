// Data warga/NPC: nama, rumah, dialog basa-basi, dan keluhan yang jadi case.
// Semua teks Bahasa Indonesia.
export interface NpcDef {
  id: string;
  name: string;
  /** Rumah warga ini (untuk dialog), mis. "C" = Rumah C. */
  home?: string;
  /** Case lapangan yang bisa diambil dari NPC ini (indeks FIELD_CASES). */
  caseIdx?: number;
  /** Obrolan pembuka (selalu tampil). */
  lines: string[];
  /** Keluhan soal rumahnya (tampil bila case terkait belum selesai). */
  complaint?: string[];
  /** Ucapan setelah case-nya selesai. */
  solved?: string[];
}

// Urutan = urutan spawn di lapangan (4 trotoar + 2 halaman).
export const FIELD_NPCS: NpcDef[] = [
  {
    id: "sari",
    name: "Bu Sari",
    home: "C",
    caseIdx: 0,
    lines: [
      "Halo, Teknisi! Kebetulan banget lewat sini.",
      "Kamu dari FiberLab, ya? Seragamnya hafal saya.",
    ],
    complaint: [
      "Internet rumah saya (Rumah C) mati total sejak pagi!",
      "Lampu LOS di ONT merah terus. Anak saya nangis gara-gara nggak bisa nonton.",
      "Tolong dicek ya… kamu bisa masuk ke rumah saya, pintunya nggak dikunci.",
    ],
    solved: [
      "Internetnya sudah nyala lagi! Makasih banyak ya, Teknisi!",
      "Anak saya sudah ketawa lagi nonton kartun.",
    ],
  },
  {
    id: "dedi",
    name: "Dedi",
    home: "D",
    caseIdx: 1,
    lines: [
      "Bang Teknisi! Mampir dulu, saya mau lapor.",
      "Saya Dedi, tinggal di Rumah D.",
    ],
    complaint: [
      "Internet di rumah saya lemot parah seminggu ini, streaming muter-muter terus.",
      "Kata tetangga, yang sejalur ODP-2 juga pada lemot. Mungkin dari tiangnya?",
      "Silakan masuk rumah saya buat ngecek kalau perlu.",
    ],
    solved: [
      "Wih, sekarang ngebut lagi! Download 100 Mbps tembus!",
      "Makasih Bang, traktir gorengan kapan-kapan!",
    ],
  },
  {
    id: "budi",
    name: "Pak Budi",
    home: "A",
    lines: [
      "Pagi, Teknisi! Lagi patroli jaringan ya?",
      "Internet rumah saya (Rumah A) aman-aman saja, alhamdulillah.",
      "Kalau butuh teh manis, mampir saja ke rumah.",
    ],
  },
  {
    id: "nina",
    name: "Nina",
    home: "B",
    lines: [
      "Hai kak! Lagi benerin internet ya?",
      "Rumah saya (Rumah B) sih normal, semalam masih bisa video call.",
      "Eh, katanya di balai warga ada dingdong baru, sudah coba belum?",
    ],
  },
  {
    id: "satpam",
    name: "Pak Satpam",
    lines: [
      "Hormat, Teknisi! Area lab aman terkendali.",
      "Tolong jangan parkir mobil di depan gerbang ya, menghalangi patroli.",
      "Kalau mau ke kota, lewat jalan baru ke selatan, sekarang sudah ada pertigaan.",
    ],
  },
  {
    id: "ani",
    name: "Teh Ani",
    lines: [
      "Teh Ani jualan gorengan di gerbang distrik, mampir ya!",
      "Warga sini ramah-ramah, kalau ada gangguan internet langsung lapor saja.",
    ],
  },
];

// Urutan = urutan spawn di distrik/kota.
export const DISTRICT_NPCS: NpcDef[] = [
  {
    id: "rina",
    name: "Mbak Rina",
    lines: [
      "Hai! Lagi jalan santai nih di trotoar kota.",
      "Kota makin rapi ya sejak ada jalan baru dari arah lab.",
      "Ngomong-ngomong, TV di balai warga channel-nya bisa diganti lho, tekan E saja.",
    ],
  },
  {
    id: "haji",
    name: "Pak Haji",
    lines: [
      "Assalamu'alaikum, Teknisi. Sehat-sehat?",
      "Saya mau ngasih tahu, lampu jalan di perempatan sekarang terang.",
      "Hati-hati kalau hujan, jalannya agak licin. Semangat bertugas!",
    ],
  },
  {
    id: "dito",
    name: "Dito",
    lines: [
      "Kejaaarr aku kalau bisa! Hihihi!",
      "Bolanya kenceng banget tendangannya!",
      "Awas ya, aku jago main bola!",
    ],
  },
  {
    id: "sinta",
    name: "Sinta",
    lines: [
      "Hai kak! Lagi main kejar-kejaran nih!",
      "Ayunannya enak, tapi antre sama Dito...",
      "Hati-hati bolanya ya kak!",
    ],
  },
  {
    id: "raka",
    name: "Raka",
    lines: [
      "Tendang ke sini! Ke sini!",
      "Aku kipernya! Gawangnya selokan itu!",
      "Seru banget main di taman kota!",
    ],
  },
  {
    id: "wati",
    name: "Bu Wati",
    lines: [
      "Anak-anak lagi main bola, saya yang jagain.",
      "Taman kotanya bersih ya sekarang.",
      "Hati-hati mainnya, jangan sampai jatuh!",
    ],
  },
];

/** Label hari dalam Bahasa Indonesia, indeks 0 = Senin. */
export const DAY_NAMES = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

/** Format jam game: "Senin • Hari 1 • 08:00". */
export function formatClock(gameMin: number): string {
  const dayIdx = Math.floor(gameMin / 1440);
  const name = DAY_NAMES[dayIdx % 7];
  const hh = String(Math.floor((gameMin % 1440) / 60)).padStart(2, "0");
  const mm = String(Math.floor(gameMin % 60)).padStart(2, "0");
  return `${name} • Hari ${dayIdx + 1} • ${hh}:${mm}`;
}

/** Malam: sebelum 06:00 atau sesudah 18:00. */
export function isNightAt(gameMin: number): boolean {
  const h = (gameMin % 1440) / 60;
  return h < 6 || h >= 18;
}
