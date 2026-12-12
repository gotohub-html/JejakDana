// Jalankan dengan bun scripts/audit-skenario.ts. Semua data dibuat di memori.
// "Tinjau" mencakup usulan aturan baru. Ini bukan tes regresi atau syarat rilis.
import { buildLaporDraft, computeProjectSummary, detectDuplicatePhoto } from "../src/lib/anomaly";
import { projectGeofence, offsetCoordinatesMeters } from "../src/lib/geo";
import { verificationSubmitSchema } from "../src/lib/schemas";
import { SEED_PROJECTS, SEED_VILLAGE } from "../src/lib/seed-data";
import { claimTarget, communitySummary, parseVolume, progressDecreased, volumePct, workTarget } from "../src/lib/work-progress";
import type { CitizenVerification, ProjectRecord } from "../src/lib/types";

const rows: string[] = [];
let gaps = 0;
const check = (id: string, scenario: string, actual: unknown, expected: unknown) => {
  const ok = Object.is(actual, expected);
  if (!ok) gaps++;
  rows.push([id, scenario, String(actual), String(expected), ok ? "OK" : "Tinjau"].join(" | "));
};

const seed = (code: string) => SEED_PROJECTS.find(p => p.code === code)!;
const road = seed("CM-01");
const target = workTarget(road)!;
const claim = road.progressUpdates.find(p => p.id === "prog-cm01-2")!;
const light = workTarget(seed("CM-10"))!;
const paid = road.disbursements[0]!;
// Hilangkan anomali lain agar setiap simulasi mengisolasi satu keputusan.
const base: ProjectRecord = {
  ...road, findingOrigins: [], verifications: [], responses: [], progressUpdates: [claim],
  disbursements: [{ ...paid, status: "cair", pct: 30, amountMillion: 126 }],
};
const report = (id: string, extra: Partial<CitizenVerification> = {}): CitizenVerification => ({
  ...road.verifications[0]!, id, userId: id, userLabel: "Warga " + id,
  progressUpdateId: claim.id, observedVolume: 90, detailPhotoUrl: "detail-" + id,
  ...extra,
});
const summary = (changes: Partial<ProjectRecord>) => {
  const p = { ...base, ...changes };
  return computeProjectSummary(p, [p]);
};
const votes = [report("A"), report("B"), report("C")];
const estimates = (reports: CitizenVerification[], project = base) => {
  const p = summary({ ...project, verifications: reports });
  return communitySummary(p.publicVerifications, p.latestPhoto?.id ?? null, claimTarget(p));
};

check("V01", "180 m dari 600 m", volumePct(target, 180), 30);
check("V02", "599,9 m belum tuntas", volumePct(target, parseVolume("599,9")), 99);
check("V03", "Lebih dari target ditolak", volumePct(target, 601), null);
check("V04", "Pecahan titik lampu ditolak", volumePct(light, 14.5), null);
check("V05", "180 ke 179,5 m memerlukan alasan meski tetap 30%", progressDecreased(claim, 30, 179.5), true);
check("V06", "Format lokal 1.000 dibaca sebagai seribu atau diminta konfirmasi", parseVolume("1.000") !== 1, true);
check("V07", "Target lama 600 menjadi 900, klaim tetap sama, perkiraan 90 m tetap 15%", estimates(votes, { ...base, targetVolume: 900 }).pct, 15);
check("V08", "Satu unit tanpa rincian tidak dikonversi menjadi persen otomatis", workTarget(seed("CM-07")), null);
const training = workTarget(seed("CM-08"));
check("V09", "Target peserta dipakai sebagai satu-satunya ukuran progres pelatihan", !!training && volumePct(training, 40) === 100, false);
const form = {
  signPresent: true, progressUpdateId: claim.id, lat: 0, lng: 0, gpsAccuracyM: 10,
  photoDataUrl: "foto-contoh-luas", detailPhotoDataUrl: "foto-contoh-detail",
  physicalState: "sudah_selesai", verdict: "sesuai", observedVolume: 0,
};
check("V10", "Skema menerima sudah selesai dengan volume 0 m", verificationSubmitSchema.safeParse(form).success, false);
check("V11", "Skema mengizinkan konfirmasi belum ada pekerjaan untuk klaim nol",
  verificationSubmitSchema.safeParse({ ...form, progressUpdateId: "klaim-nol", physicalState: "belum_ada" }).success, true);
check("V12", "Melaporkan kualitas buruk meski volume sudah penuh",
  verificationSubmitSchema.safeParse({ ...form, observedVolume: 600, verdict: "tidak_sesuai",
    mismatchReason: "kualitas_kurang_baik", note: "Permukaan beton retak di dekat jembatan." }).success, true);

check("W01", "Dua perkiraan belum menghasilkan persentase", estimates(votes.slice(0, 2)).pct, null);
check("W02", "Median 90, 120, 600 m", estimates([votes[0]!, report("B", { observedVolume: 120 }), report("C", { observedVolume: 600 })]).median, 120);
check("W03", "Akun 6 hari, GPS lemah, luar radius dan tersembunyi tidak masuk median",
  estimates([report("D", { accountAgeDays: 6 }), report("E", { lowAccuracy: true }),
    report("F", { withinGeofence: false }), report("G", { moderation: "disembunyikan" })]).count, 0);
const peer = report("C", { isPeer: true, peerVerificationId: "A", peerVerdict: "berbeda" });
const replies = [report("A"), report("B"), peer];
check("W04", "Bukti berbeda dari warga A tetap dapat menilai desa tidak sesuai", estimates(replies).peers.get("A")?.berbeda, 1);
check("W05", "Tiga penilaian termasuk cek ulang tidak dihitung empat kali", summary({ verifications: replies }).validMismatchCount, 3);
check("W06", "Tiga suara berbeda akun memicu tindak lanjut", summary({ verifications: votes }).badge, "perlu_tindak_lanjut");
check("W07", "Satu suara sesuai tidak membatalkan tiga suara sah", summary({ verifications: [...votes, report("D", { verdict: "sesuai", mismatchReason: undefined })] }).badge, "perlu_tindak_lanjut");
const next = { ...claim, id: "baru", capturedAtIso: "2026-12-10T12:00:00Z" };
const refreshed = summary({ progressUpdates: [claim, next], verifications: votes });
check("W08", "Suara lama tidak ikut kuorum klaim baru", refreshed.validMismatchCount, 0);
check("W09", "Pembaruan identik mempertahankan status tindak lanjut", refreshed.badge, "perlu_tindak_lanjut");
check("W10", "Laporan lama tanpa foto detail dipisahkan dari kuorum dua foto", summary({ verifications: votes.map(v => ({ ...v, detailPhotoUrl: undefined })) }).validMismatchCount, 0);
check("W11", "Temuan tersembunyi menurunkan kuorum", summary({ verifications: [report("A", { moderation: "disembunyikan" }), report("B"), report("C")] }).validMismatchCount, 2);
check("W12", "Penilaian oleh satu akun berulang tidak menambah kuorum", summary({ verifications: [report("A"), report("A"), report("A")] }).validMismatchCount, 1);
check("W13", "Setelah klaim baru, riwayat tiga laporan masih ada", refreshed.publicVerifications.length, 3);
check("W14", "Akun berusia tepat tujuh hari memenuhi syarat", estimates([report("D", { accountAgeDays: 7 })]).count, 1);
check("W15", "Laporan tanpa ukuran tidak ditafsirkan sebagai nol", estimates([report("A", { observedVolume: undefined }), report("B"), report("C")]).median, null);
check("W16", "Bukti di luar radius tidak menambah hitungan cek ulang", estimates([{ ...peer, withinGeofence: false }, report("A")]).peers.size, 0);

check("B01", "GPS desa berakurasi 200 m tidak menghasilkan lencana hijau", summary({ progressUpdates: [{ ...claim, gpsAccuracyM: 200 }] }).badge !== "terverifikasi_lokasi", true);
const end = offsetCoordinatesMeters(road.lat, road.lng, 250, 0);
check("B02", "Contoh jalan lurus, titik pada ruas 250 m dari pin dapat diverifikasi", projectGeofence(end.lat, end.lng, road).withinGeofence, true);
check("B03", "Foto progres sama di proyek sendiri terdeteksi", !!detectDuplicatePhoto(claim.photoHash, road.code, [road]), true);
check("B04", "Draf sebelum kuorum memakai permintaan klarifikasi", buildLaporDraft(summary({ verifications: [report("A")] }), "https://example.test").startsWith("DRAF PERMINTAAN"), true);
check("B05", "Belum ada laporan fisik tidak berarti selisih 0", summary({ progressUpdates: [] }).gapPoints, null);
for (const [points, expected] of [[20, "terverifikasi_lokasi"], [21, "perlu_dicek"]] as const) {
  check("B" + points, "Selisih " + points + " poin", summary({ disbursements: [{ ...paid, amountMillion: 420 * (30 + points) / 100, status: "cair" }] }).badge, expected);
}
const year = SEED_PROJECTS.filter(p => p.fiscalYear === SEED_VILLAGE.fiscalYear);
check("D01", "Pagu bidang sama dengan APBDes", SEED_VILLAGE.fields.reduce((sum, f) => sum + f.budgetMillion, 0), SEED_VILLAGE.totalBudgetMillion);
check("D02", "Jumlah termin sesuai pagu tiap proyek tahun aktif", year.filter(p => p.disbursements.reduce((s, d) => s + d.amountMillion, 0) !== p.budgetMillion).length, 0);
check("D03", "Total proyek dan operasional sesuai APBDes", year.reduce((s, p) => s + p.budgetMillion, 0) + SEED_VILLAGE.fields.find(f => f.key === "pemerintahan")!.budgetMillion, SEED_VILLAGE.totalBudgetMillion);
console.log("ID | Skenario | Hasil | Sasaran audit | Status\n--- | --- | --- | --- | ---");
console.log(rows.join("\n"));
console.log("\n" + rows.length + " skenario, " + (rows.length - gaps) + " sesuai sasaran, " + gaps + " perlu tinjauan.");
