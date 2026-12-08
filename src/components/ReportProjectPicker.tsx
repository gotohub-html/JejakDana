"use client";

import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { useState } from "react";
import type { ComputedProject } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

type ReportProject = Pick<ComputedProject, "code" | "title" | "locationLabel" | "fiscalYear" | "badge">;

export function ReportProjectPicker({ projects }: { readonly projects: readonly ReportProject[] }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase("id");
  const visible = projects.filter((project) =>
    [project.code, project.title, project.locationLabel, project.fiscalYear].join(" ").toLocaleLowerCase("id").includes(term),
  );

  return (
    <div className="mt-5 space-y-3">
      <label htmlFor="report-project" className="block text-sm font-semibold text-navy">
        Cari proyek
      </label>
      <div className="relative">
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          id="report-project"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nama, kode, atau lokasi"
          className="min-h-12 w-full rounded-full border border-[#DCE3DF] bg-[#F4F7F5] py-2 pl-11 pr-4 text-base text-navy placeholder:text-muted focus:bg-white focus:outline-none"
        />
      </div>
      <p role="status" className="text-xs text-muted">
        {visible.length ? `${visible.length} proyek` : "Tidak ada proyek yang cocok."}
      </p>
      <ul className="grid gap-3.5">
        {visible.map((project) => (
          <li key={project.code} className="rounded-[24px] border border-[#E4EAE6] bg-white p-5 shadow-[0_6px_20px_rgba(11,31,59,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted">{project.code}, TA {project.fiscalYear}</p>
              <StatusBadge badge={project.badge} compact />
            </div>
            <h2 className="mt-1.5 text-base font-bold text-navy">{project.title}</h2>
            <p className="mt-1 text-sm text-muted">{project.locationLabel}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                href={`/proyek/${project.code}/lapor`}
                aria-label={`Buat draf LAPOR! untuk ${project.title}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
              >
                Buat draf LAPOR! <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                href={`/proyek/${project.code}/cek`}
                aria-label={`Verifikasi lapangan untuk ${project.title}`}
                className="inline-flex min-h-11 items-center rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-5 text-sm font-semibold text-field-green-dark transition-colors hover:bg-[#DCE8DA]"
              >
                Verifikasi lapangan
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
