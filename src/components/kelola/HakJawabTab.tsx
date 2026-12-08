"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { useMemo, useState } from "react";
import type { ComputedProject } from "@/lib/types";
import { StatusBadge } from "../StatusBadge";

interface TabProps {
  readonly project: ComputedProject;
  readonly isOfficialRole: boolean;
  readonly onProjectUpdated: (project: ComputedProject) => void;
}

export function HakJawabTab({ project, isOfficialRole, onProjectUpdated }: TabProps) {
  const router = useRouter();
  const [responseMessage, setResponseMessage] = useState<string>("");
  const [responseLoading, setResponseLoading] = useState<boolean>(false);
  const [responseError, setResponseError] = useState<string | null>(null);
  const [responseNotice, setResponseNotice] = useState<string | null>(null);

  const sortedResponsesChronological = useMemo(
    () => [...project.responses].sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso)),
    [project],
  );

  async function handleSubmitOfficialResponse(e: React.FormEvent) {
    e.preventDefault();
    if (!isOfficialRole) {
      return;
    }
    setResponseLoading(true);
    setResponseError(null);
    setResponseNotice(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(project.code)}/responses`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: responseMessage.trim() }),
        },
      );
      const data = (await res.json()) as {
        readonly project?: ComputedProject;
        readonly error?: string;
      };
      if (!res.ok || !data.project) {
        setResponseError(
          data.error ?? "Gagal menerbitkan hak jawab resmi.",
        );
        return;
      }
      const updated = data.project;
      onProjectUpdated(updated);
      setResponseMessage("");
      setResponseNotice(
        `Hak jawab resmi untuk ${updated.code} telah diterbitkan dan langsung tampil pada halaman publik proyek.`,
      );
      router.refresh();
    } catch {
      setResponseError("Gagal terhubung ke peladen hak jawab.");
    } finally {
      setResponseLoading(false);
    }
  }

  return (
      <section className="mt-6">
        <div className="rounded-[24px] border border-[#E4EAE6] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6ECE8] pb-4">
            <div>
              <p className="text-xs font-semibold text-muted tabular">
                {project.code}, {project.locationLabel}
              </p>
              <h2 className="mt-1 text-xl font-bold text-navy">
                Hak Jawab Resmi: {project.title}
              </h2>
            </div>
            <StatusBadge badge={project.badge} />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] px-4 py-3 text-xs text-muted tabular">
            <span>
              {project.validMismatchCount} dari{" "}
              {project.totalPublishedVerifications} verifikasi warga
              valid menyatakan tidak sesuai
            </span>
            <Link
              href={`/proyek/${project.code}`}
              className="font-semibold text-field-green-dark underline decoration-[#DCE8DA] underline-offset-4 hover:text-navy"
            >
              Lihat di halaman publik {project.code}
            </Link>
          </div>

          <div className="mt-5">
            <h3 className="text-sm font-bold text-navy">
              Riwayat tanggapan perangkat desa (
              <span className="tabular">
                {sortedResponsesChronological.length}
              </span>
              )
            </h3>

            {sortedResponsesChronological.length === 0 ? (
              <p className="mt-3 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4 text-xs text-muted">
                Belum ada hak jawab resmi untuk proyek ini. Tulis klarifikasi
                jadwal, kendala material, atau rencana tindak lanjut di bawah.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {sortedResponsesChronological.map((resp) => (
                  <li
                    key={resp.id}
                    className="rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-navy">
                        {resp.authorName} ({resp.authorRole})
                      </span>
                      <span className="text-muted tabular">
                        {resp.createdAtLabel}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-navy">
                      {resp.message}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form
            onSubmit={handleSubmitOfficialResponse}
            className="mt-6 border-t border-[#E6ECE8] pt-5"
          >
            <label
              htmlFor="hak-jawab-textarea"
              className="flex items-center gap-2 text-xs font-bold text-navy"
            >
              <FileText size={14} />
              <span>Tulis hak jawab resmi baru (15 sampai 600 karakter)</span>
            </label>
            <textarea
              id="hak-jawab-textarea"
              rows={4}
              maxLength={600}
              disabled={!isOfficialRole}
              value={responseMessage}
              onChange={(e) => setResponseMessage(e.target.value)}
              placeholder="Contoh: Pengiriman material tahap kedua dijadwalkan ulang pada pekan pertama Desember karena penyesuaian akses truk ke Dusun Krajan."
              className="mt-2 w-full rounded-xl border border-[#DCE3DF] bg-[#F4F7F5] px-3.5 py-2.5 text-sm text-navy disabled:cursor-not-allowed disabled:opacity-60"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs text-muted tabular">
              <span>Minimal 15 karakter</span>
              <span>{responseMessage.trim().length} / 600 karakter</span>
            </div>

            {!isOfficialRole ? (
              <p className="mt-3 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg px-4 py-2.5 text-xs text-status-amber">
                Aktifkan sesi Perangkat Desa pada panel di atas untuk
                menerbitkan hak jawab resmi.
              </p>
            ) : null}

            {responseError ? (
              <p className="mt-3 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-2.5 text-xs text-status-red">
                {responseError}
              </p>
            ) : null}

            {responseNotice ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-[#DCE8DA] bg-[#EBF3EA] px-4 py-2.5 text-xs font-semibold text-field-green-dark">
                <span>{responseNotice}</span>
                <Link
                  href={`/proyek/${project.code}`}
                  className="underline decoration-[#DCE8DA] underline-offset-4 hover:text-navy"
                >
                  Lihat di halaman publik
                </Link>
              </div>
            ) : null}

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={
                  !isOfficialRole ||
                  responseLoading ||
                  responseMessage.trim().length < 15
                }
                className="min-h-11 rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
              >
                {responseLoading
                  ? "Menerbitkan..."
                  : "Terbitkan Hak Jawab Resmi"}
              </button>
            </div>
          </form>
        </div>
      </section>
  );
}
