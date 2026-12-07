"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatCompactMillion, type ComputedProject } from "@/lib/types";
import { SignalChip, StatusBadge } from "../StatusBadge";

interface TabProps {
  readonly project: ComputedProject;
  readonly isOfficialRole: boolean;
  readonly onProjectUpdated: (project: ComputedProject) => void;
}

export function TerminTab({ project, isOfficialRole, onProjectUpdated }: TabProps) {
  const router = useRouter();
  const [confirmStageId, setConfirmStageId] = useState<string | null>(null);
  const [disbursementLoading, setDisbursementLoading] = useState<boolean>(false);
  const [disbursementNotice, setDisbursementNotice] = useState<string | null>(null);
  const [disbursementError, setDisbursementError] = useState<string | null>(null);

  async function handleConfirmDisbursement(stageId: string) {
    if (!isOfficialRole) {
      return;
    }
    setDisbursementLoading(true);
    setDisbursementError(null);
    setDisbursementNotice(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(project.code)}/disbursements`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stageId }),
        },
      );
      const data = (await res.json()) as {
        readonly project?: ComputedProject;
        readonly error?: string;
      };
      if (!res.ok || !data.project) {
        setDisbursementError(
          data.error ?? "Gagal memperbarui status pencairan termin.",
        );
        return;
      }
      const updated = data.project;
      onProjectUpdated(updated);
      setConfirmStageId(null);
      setDisbursementNotice(
        `Termin dicatat cair untuk ${updated.code}. Dana cair kini ${updated.disbursedPct}% dengan selisih ${updated.gapPoints ?? 0} poin.`,
      );
      router.refresh();
    } catch {
      setDisbursementError("Gagal terhubung ke peladen pencairan termin.");
    } finally {
      setDisbursementLoading(false);
    }
  }

  return (
      <section className="mt-6 space-y-6">
        <div className="rounded-xl border border-[#D5D5CD] bg-white p-5">
          <div>
            <h2 className="text-lg font-bold text-navy">
              Pencatatan Termin Pencairan Dana
            </h2>
            <p className="mt-1 text-sm text-muted">
              Tandai tahap pencairan yang sudah terealisasi agar persentase
              dana cair dan selisih terhadap progres fisik otomatis dihitung
              ulang.
            </p>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#D5D5CD] bg-canvas p-4">
              <p className="text-xs text-muted">Pagu anggaran</p>
              <p className="font-kpi mt-1 text-2xl font-bold text-navy">
                {formatCompactMillion(project.budgetMillion)}
              </p>
            </div>
            <div className="rounded-xl border border-sage-border bg-sage p-4">
              <p className="text-xs text-field-green-dark">
                Dana cair saat ini
              </p>
              <p className="font-kpi mt-1 text-2xl font-bold text-navy">
                {project.disbursedPct}%
              </p>
              <p className="mt-0.5 text-xs text-field-green-dark tabular">
                {formatCompactMillion(project.disbursedMillion)}
              </p>
            </div>
            <div className="rounded-xl border border-[#D5D5CD] bg-canvas p-4">
              <p className="text-xs text-muted">Progres fisik terakhir</p>
              <p className="font-kpi mt-1 text-2xl font-bold text-navy">
                {project.latestProgressPct !== null
                  ? `${project.latestProgressPct}%`
                  : "0%"}
              </p>
            </div>
            <div className="rounded-xl border border-[#D5D5CD] bg-canvas p-4">
              <p className="text-xs text-muted">Selisih cair dan fisik</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <p className="font-kpi text-2xl font-bold text-navy">
                  {project.gapPoints !== null
                    ? `${project.gapPoints} poin`
                    : "Belum diukur"}
                </p>
                <StatusBadge badge={project.badge} compact />
              </div>
            </div>
          </div>

          {project.anomalies.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted">
                Penanda aktif:
              </span>
              {project.anomalies.map((sig) => (
                <SignalChip key={`${sig.kind}-${sig.label}`} signal={sig} />
              ))}
            </div>
          ) : null}

          {!isOfficialRole ? (
            <div className="mt-4 rounded-[8px] border border-[#EAD39C] bg-status-amber-bg px-4 py-3 text-xs text-status-amber">
              Masuk sebagai Perangkat Desa pada panel di atas untuk menandai
              pencairan termin anggaran.
            </div>
          ) : null}

          {disbursementNotice ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-sage-border bg-sage px-4 py-3 text-xs font-semibold text-field-green-dark tabular">
              <span>{disbursementNotice}</span>
              <Link
                href={`/proyek/${project.code}`}
                className="underline decoration-sage-border underline-offset-4 hover:text-navy"
              >
                Lihat di halaman publik
              </Link>
            </div>
          ) : null}

          {disbursementError ? (
            <div className="mt-4 rounded-[8px] border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-xs font-semibold text-status-red">
              {disbursementError}
            </div>
          ) : null}

          <div className="mt-5 space-y-3 md:hidden">
            {project.disbursements.map((stage) => {
              const isConfirming = confirmStageId === stage.id;
              return (
                <article
                  key={stage.id}
                  className="rounded-xl border border-[#D5D5CD] bg-canvas p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-navy">
                      {stage.label}
                    </p>
                    <span
                      className={`inline-flex rounded-[4px] px-2.5 py-1 text-xs font-semibold ${
                        stage.status === "cair"
                          ? "bg-status-green-bg text-status-green"
                          : "bg-status-slate-bg text-status-slate"
                      }`}
                    >
                      {stage.status === "cair" ? "Cair" : "Rencana"}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[#D5D5CD] pt-3 text-xs">
                    <div>
                      <dt className="text-muted">Porsi pagu</dt>
                      <dd className="mt-0.5 font-semibold text-navy tabular">
                        {stage.pct}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Nominal</dt>
                      <dd className="mt-0.5 font-semibold text-navy tabular">
                        {formatCompactMillion(stage.amountMillion)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Tanggal</dt>
                      <dd className="mt-0.5 text-muted tabular">
                        {stage.dateLabel}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 border-t border-[#D5D5CD] pt-3">
                    {stage.status === "rencana" ? (
                      isConfirming && isOfficialRole ? (
                        <div className="flex flex-col gap-2 rounded-[8px] border border-[#D5D5CD] bg-white p-3">
                          <p className="text-xs text-muted">Tanggal cair dicatat otomatis dengan jam server saat Anda menekan konfirmasi.</p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={
                                disbursementLoading || !isOfficialRole
                              }
                              onClick={() =>
                                handleConfirmDisbursement(stage.id)
                              }
                              className="flex-1 rounded-[8px] bg-field-green-dark px-3 py-2 text-xs font-semibold text-white hover:bg-navy disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {disbursementLoading
                                ? "Menyimpan..."
                                : "Konfirmasi cair"}
                            </button>
                            <button
                              type="button"
                              disabled={disbursementLoading}
                              onClick={() => setConfirmStageId(null)}
                              className="rounded-[8px] border border-[#D5D5CD] bg-white px-3 py-2 text-xs font-semibold text-navy"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!isOfficialRole}
                          onClick={() => {
                            setConfirmStageId(stage.id);
                          }}
                          className="w-full rounded-[8px] bg-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Tandai termin cair
                        </button>
                      )
                    ) : (
                      <span className="text-xs text-muted">
                        Sudah tercatat
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-5 hidden overflow-x-auto rounded-xl border border-[#D5D5CD] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[#D5D5CD] bg-canvas text-xs font-bold text-muted">
                <tr>
                  <th className="px-4 py-3">Tahap</th>
                  <th className="px-4 py-3">Porsi pagu</th>
                  <th className="px-4 py-3">Nominal</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5D5CD] bg-white">
                {project.disbursements.map((stage) => {
                  const isConfirming = confirmStageId === stage.id;
                  return (
                    <tr key={stage.id} className="align-top">
                      <td className="px-4 py-3.5 font-semibold text-navy">
                        {stage.label}
                      </td>
                      <td className="px-4 py-3.5 text-navy tabular">
                        {stage.pct}%
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-navy tabular">
                        {formatCompactMillion(stage.amountMillion)}
                      </td>
                      <td className="px-4 py-3.5 text-muted tabular">
                        {stage.dateLabel}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-[4px] px-2.5 py-1 text-xs font-semibold ${
                            stage.status === "cair"
                              ? "bg-status-green-bg text-status-green"
                              : "bg-status-slate-bg text-status-slate"
                          }`}
                        >
                          {stage.status === "cair" ? "Cair" : "Rencana"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {stage.status === "rencana" ? (
                          isConfirming && isOfficialRole ? (
                            <div className="inline-flex flex-col items-end gap-2 rounded-[8px] border border-[#D5D5CD] bg-canvas p-3 text-left">
                              <p className="text-xs text-muted">Tanggal cair dicatat otomatis dengan jam server saat Anda menekan konfirmasi.</p>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    disbursementLoading || !isOfficialRole
                                  }
                                  onClick={() =>
                                    handleConfirmDisbursement(stage.id)
                                  }
                                  className="rounded-[8px] bg-field-green-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {disbursementLoading
                                    ? "Menyimpan..."
                                    : "Konfirmasi cair"}
                                </button>
                                <button
                                  type="button"
                                  disabled={disbursementLoading}
                                  onClick={() => setConfirmStageId(null)}
                                  className="rounded-[8px] border border-[#D5D5CD] bg-white px-3 py-1.5 text-xs font-semibold text-navy"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!isOfficialRole}
                              onClick={() => {
                                setConfirmStageId(stage.id);
                              }}
                              className="rounded-[8px] bg-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Tandai termin cair
                            </button>
                          )
                        ) : (
                          <span className="text-xs text-muted">
                            Sudah tercatat
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
  );
}
