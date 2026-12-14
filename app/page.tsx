"use client";

import { useEffect, useState } from "react";
import TopologyScene from "@/components/TopologyScene";
import CableScene from "@/components/CableScene";
import SpliceLabScene from "@/components/SpliceLabScene";

type Mode = "topologi" | "kabel" | "lab";

const MODES: Array<{ id: Mode; name: string; desc: string }> = [
  {
    id: "topologi",
    name: "Topologi",
    desc: "Jelajahi jaringan FTTH: OLT → ODC → ODP → rumah. Klik perangkat untuk fungsinya.",
  },
  {
    id: "kabel",
    name: "Struktur Kabel",
    desc: "Bedah kabel 1–32 core: jaket, aramid, tube, dan kode warna tiap serat.",
  },
  {
    id: "lab",
    name: "Lab Splicing",
    desc: "Jadi teknisi: jalan (WASD), ambil alat (E), dan selesaikan 8 tahap fusion splicing.",
  },
];

export default function Home() {
  // Selalu 'lab' saat render awal (termasuk SSR) agar tidak hydration mismatch;
  // query ?mode= dibaca setelah mount.
  const [mode, setMode] = useState<Mode>("lab");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("mode");
    if (q === "topologi" || q === "kabel" || q === "lab") {
      // Baca ?mode= setelah mount agar HTML SSR/hydration selalu konsisten.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode(q);
    }
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <header className="flex shrink-0 items-center gap-4 border-b border-slate-800 bg-slate-950 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-400 font-mono text-lg font-black text-slate-950">
            ≋
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight">
              FiberLab <span className="text-amber-400">3D</span>
            </p>
            <p className="text-[11px] text-slate-400">Simulasi Fiber Optik Interaktif</p>
          </div>
        </div>
        <nav className="ml-2 flex gap-1.5" aria-label="Mode simulasi">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`rounded-md px-4 py-1.5 text-sm font-semibold transition-colors ${
                mode === m.id
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800/70 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {m.name}
            </button>
          ))}
        </nav>
        <p className="ml-auto hidden max-w-md text-right text-xs leading-snug text-slate-400 lg:block">
          {MODES.find((m) => m.id === mode)?.desc}
        </p>
      </header>

      <main className="relative min-h-0 flex-1">
        {mode === "topologi" && <TopologyScene />}
        {mode === "kabel" && <CableScene />}
        {mode === "lab" && <SpliceLabScene />}
      </main>
    </div>
  );
}
