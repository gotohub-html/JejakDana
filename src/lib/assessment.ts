type Review = {
  photosReady: boolean;
  physicalState: string | null;
  signPresent: boolean | null;
  invalidVolume: boolean;
  verdict: string | null;
  mismatchReason: string | null;
  note: string;
  peerPending: boolean;
  resolution: "teratasi" | "masih_ada" | "pending" | null;
};

export function assessmentIssue(r: Review): string | null {
  if (!r.photosReady) return "Periksa dan konfirmasi kedua foto pada langkah 2.";
  if (!r.physicalState) return "Pilih kondisi fisik pekerjaan.";
  if (r.signPresent === null) return "Pilih apakah papan proyek terpasang.";
  if (r.invalidVolume) return "Periksa volume pekerjaan.";
  if (!r.verdict) return "Pilih apakah kondisi sesuai dengan laporan desa.";
  if (r.verdict === "tidak_sesuai") {
    if (!r.mismatchReason) return "Pilih alasan ketidaksesuaian.";
    if (r.note.trim().length < 10) return "Tulis catatan faktual minimal 10 karakter.";
  }
  if (r.note.trim().length > 280) return "Batasi catatan hingga 280 karakter.";
  if (r.peerPending) return "Pilih hasil cek ulang temuan warga.";
  if (r.resolution === "pending") return "Pilih hasil cek perbaikan.";
  if (r.resolution === "teratasi" && (r.verdict !== "sesuai" || r.physicalState === "belum_ada"))
    return "Periksa hasil cek perbaikan dan kondisi pekerjaan.";
  return null;
}
