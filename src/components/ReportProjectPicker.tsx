"use client";

import Link from "next/link";
import { Search, ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ComputedProject } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

type ReportProject = Pick<ComputedProject, "code" | "title" | "locationLabel" | "fiscalYear" | "badge">;

export function ReportProjectPicker({ projects }: { projects: readonly ReportProject[] }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const term = query.trim().toLocaleLowerCase("id");
  const visible = projects.filter(p =>
    [p.code, p.title, p.locationLabel, p.fiscalYear].join(" ").toLocaleLowerCase("id").includes(term),
  );
  return (
    <div className="mt-6">
      <label htmlFor="lapor-cari" className="mb-2 block text-sm font-semibold">Cari proyek</label>
      <div className="relative">
        <Search size={18} aria-hidden="true" className="absolute left-3 top-3.5 text-muted" />
        <input id="lapor-cari" type="search" value={query} className="jd-input" placeholder="Kode, nama, lokasi, atau tahun"
          onChange={event => { setQuery(event.target.value); setOpen(null); }} />
      </div>
      <p className="my-4 text-sm text-muted" role="status">
        {visible.length ? visible.length + " proyek · Semua tahun" : "Proyek belum ditemukan. Coba kode proyek atau nama dusun."}
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {visible.map(p => (
          <li key={p.code}>
            <button type="button" className="flex w-full items-center justify-between gap-4 py-4 text-left hover:bg-surface"
              aria-expanded={open === p.code} aria-controls={"pilihan-" + p.code}
              onClick={event => {
                const trigger = event.currentTarget;
                setOpen(open === p.code ? null : p.code);
                if (open !== p.code) requestAnimationFrame(() => {
                  const row = trigger.closest("li");
                  if (row && row.getBoundingClientRect().bottom > window.innerHeight - 100)
                    row.scrollIntoView({block: "center"});
                });
              }}>
              <span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  {p.code} · TA {p.fiscalYear}<StatusBadge badge={p.badge} compact />
                </span>
                <strong className="mt-1 block">{p.title}</strong>
                <span className="text-sm text-muted">{p.locationLabel}</span>
              </span>
              <ChevronDown aria-hidden className={open === p.code ? "shrink-0 rotate-180" : "shrink-0"} size={19}/>
            </button>
            <div id={"pilihan-" + p.code} hidden={open !== p.code}>
              {open === p.code && <div className="mb-4 grid gap-3 rounded-xl bg-surface p-4 sm:grid-cols-2">
                <div>
                  <Link className="jd-primary" href={"/proyek/" + p.code + "/cek"}>Tambah bukti lapangan</Link>
                  <p className="mt-2 text-sm text-muted">Siapkan akun warga, lokasi, dan kamera.</p>
                </div>
                <div>
                  <Link className="jd-secondary" href={"/proyek/" + p.code + "/lapor"}>Susun draf pengaduan</Link>
                  <p className="mt-2 text-sm text-muted">Tanpa masuk. Draf tidak terkirim otomatis.</p>
                </div>
              </div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
