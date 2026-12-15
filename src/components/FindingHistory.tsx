import Link from "next/link";
import { formatMismatchReason, type ComputedProject } from "@/lib/types";

export function FindingHistory({ project }: { project: ComputedProject }) {
  if (!project.findings.length) return null;
  const published = new Map(project.publicVerifications
    .filter(v => v.moderation === "terbit").map(v => [v.id, v]));
  const current = project.latestPhoto?.id ?? null;
  return (
    <section id="tindak-lanjut" className="scroll-mt-16 border-t border-line pt-5">
      <h2 className="text-xl font-bold tracking-tight text-navy">Tindak lanjut warga</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Setelah ada progres baru dan jawaban desa berfoto, tiga warga lain perlu memeriksa bagian yang dilaporkan pada putaran yang sama. Hasil yang bertentangan membuat temuan tetap terbuka.
      </p>
      <ol className="mt-4 divide-y divide-line">
        {project.findings.map(f => {
          const replies = f.id ? project.responses.filter(r => r.findingId === f.id) : [];
          const closed = f.status === "selesai";
          const label = closed ? "Selesai · dikonfirmasi warga"
            : f.status === "ditinjau" ? "Bukti ditinjau"
            : f.reviewReady ? "Menunggu cek warga"
            : replies.length ? "Perlu tindak lanjut" : "Desa belum menjawab temuan ini";
          const checks = f.checkIds ?? [];
          const review = f.status === "ditinjau";
          return (
            <li id={f.id ? "temuan-warga-" + f.id : undefined} key={f.claimId ?? "awal"}
              className="scroll-mt-36 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-navy">
                  {f.claimId === current ? "Putaran terbaru" : "Putaran sebelumnya"} · {f.claimLabel}
                </h3>
                <span className={closed ? "text-sm font-bold text-field-green-dark" : review ? "text-sm font-bold text-status-amber" : "text-sm font-bold text-status-red"}>
                  {label}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {f.evidenceIds.length === f.legacyCount && f.legacyCount > 0
                  ? "Temuan ini dibuka berdasarkan aturan lama."
                  : (f.evidenceIds.length - f.legacyCount) + " laporan dengan dua foto."}
                {review && " Jumlah bukti yang masih terbit turun di bawah tiga. Temuan belum dinyatakan selesai."}
                {f.legacyCount > 0 && " " + f.legacyCount + " laporan satu foto tetap tersimpan di riwayat dan tidak masuk hitungan dua foto."}
              </p>
              <div className="flex flex-wrap gap-x-5">
                {f.evidenceIds.map((id, i) => {
                  const v = published.get(id);
                  if (!v) return null;
                  return (
                    <a key={id} href={"#temuan-" + id}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4">
                      Bukti {i + 1} · {v.mismatchReason ? formatMismatchReason(v.mismatchReason) : v.createdAtLabel}
                    </a>
                  );
                })}
              </div>
              {replies.map(r => (
                <a key={r.id} href={"#jawaban-" + r.id}
                  className="flex min-h-11 items-center text-sm font-semibold text-field-green-dark underline underline-offset-4">
                  Jawaban desa · {r.createdAtLabel}
                </a>
              ))}
              {checks.length > 0 && (
                <div className="mt-3 border-l-2 border-line pl-4 text-sm leading-relaxed">
                  <p className="font-semibold text-navy">
                    {closed ? "Selesai pada " + new Date(f.closedAt!).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long" })
                      : f.reviewClaimId === current ? "Cek putaran terbaru" : "Cek putaran sebelumnya"}
                  </p>
                  <p>{f.confirmations} konfirmasi · {f.objections} masih menemukan masalah</p>
                  {!closed && !f.covered && <p>Belum semua lokasi bukti asal diperiksa.</p>}
                  <div className="flex flex-wrap gap-x-5">
                    {checks.filter(id => published.has(id)).map((id, i) => (
                      <a key={id} href={"#temuan-" + id} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4">
                        Cek warga {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {!closed && f.reviewHint && <p className="mt-2 text-sm leading-relaxed text-muted">{f.reviewHint}</p>}
              {f.reviewReady && (
                <div className="mt-3">
                  <p className="mb-3 text-sm leading-relaxed text-muted">Untuk warga di luar pelapor asal dengan akun minimal 7 hari. Cek ini menggunakan jatah satu penilaian pada putaran terbaru.</p>
                  <Link href={"/proyek/" + project.code + "/cek?perbaikan=" + f.id}
                    className="inline-flex min-h-11 items-center rounded-lg bg-navy px-4 text-sm font-semibold text-white">
                    Cek perbaikan di lokasi
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
