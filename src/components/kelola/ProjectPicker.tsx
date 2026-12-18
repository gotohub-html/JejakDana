"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComputedProject } from "@/lib/types";
import { StatusBadge } from "../StatusBadge";

interface ProjectPickerProps {
  readonly projects: readonly ComputedProject[];
  readonly selectedCode: string;
  readonly disabled: boolean;
  readonly onSelect: (code: string) => void;
}

export function ProjectPicker({ projects, selectedCode, disabled, onSelect }: ProjectPickerProps) {
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [pickerQuery, setPickerQuery] = useState<string>("");
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const pickerSearchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) {
      return;
    }
    const focusTimer = window.setTimeout(() => {
      pickerSearchRef.current?.focus();
    }, 20);

    function handleClickOutside(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPickerOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [pickerOpen]);

  const filteredPickerProjects = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) {
      return projects;
    }
    return projects.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.locationLabel.toLowerCase().includes(q) ||
        p.fieldLabel.toLowerCase().includes(q),
    );
  }, [projects, pickerQuery]);

  function handlePick(code: string) {
    setPickerOpen(false);
    setPickerQuery("");
    onSelect(code);
  }

  return (
    <div ref={pickerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={pickerOpen}
        aria-haspopup="listbox"
        onClick={() => setPickerOpen((prev) => !prev)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-white px-4 text-xs font-semibold text-navy transition-colors hover:border-navy hover:bg-surface"
      >
        <span>Ganti proyek ({projects.length})</span>
        <ChevronDown
          size={15}
          className={`transition-transform ${
            pickerOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {pickerOpen ? (
        <div className="absolute left-0 z-40 mt-2 w-[min(calc(100vw-2.5rem),420px)] rounded-[24px] border border-line bg-white p-3.5 shadow-xl lg:left-auto lg:right-0">
          <div className="relative">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              ref={pickerSearchRef}
              type="text"
              role="searchbox"
              aria-label="Cari kode, nama proyek, atau lokasi"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Cari kode, nama proyek, atau lokasi..."
              className="min-h-11 w-full rounded-xl border border-control-border bg-surface py-2 pl-9 pr-11 text-sm text-navy placeholder:text-subtle focus:border-field-green-dark focus:bg-white"
            />
            {pickerQuery.length > 0 ? (
              <button
                type="button"
                aria-label="Hapus pencarian proyek"
                onClick={() => {
                  setPickerQuery("");
                  pickerSearchRef.current?.focus();
                }}
                className="absolute right-0.5 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-white hover:text-navy"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <p className="mt-2 px-1 text-xs text-muted">
            Diurutkan dari proyek prioritas (merah, belum ada bukti, perlu dicek, hingga terverifikasi).
          </p>

          <ul
            role="listbox"
            aria-label="Daftar proyek desa"
            className="mt-2 max-h-80 divide-y divide-line-soft overflow-y-auto rounded-[20px] border border-line-soft bg-surface"
          >
            {filteredPickerProjects.length === 0 ? (
              <li className="p-4 text-center text-xs text-muted">
                Tidak ada proyek yang cocok dengan pencarian.
              </li>
            ) : (
              filteredPickerProjects.map((project) => {
                const isSelected =
                  project.code === selectedCode;
                return (
                  <li key={project.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handlePick(project.code)}
                      className={`w-full p-3.5 text-left transition-colors ${
                        isSelected
                          ? "bg-sage"
                          : "bg-white hover:bg-surface"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-navy tabular">
                            {project.code}
                          </span>
                          <span className="text-xs text-muted tabular">
                            TA {project.fiscalYear}
                          </span>
                        </div>
                        <StatusBadge badge={project.badge} compact />
                      </div>
                      <p className="mt-1 text-xs font-bold text-navy">
                        {project.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular">
                        <span>
                          Cair {project.disbursedPct}% | Fisik{" "}
                          {project.latestProgressPct !== null
                            ? `${project.latestProgressPct}%`
                            : "belum dilaporkan"}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {project.openFindingCount > 0 ? (
                            <span className="font-semibold text-status-red">
                              {project.openFindingCount} temuan belum selesai
                            </span>
                          ) : null}
                          {project.findings.some(f => f.status === "terbuka") ? (
                            <span className="font-semibold text-status-amber">
                              Menunggu jawaban
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
