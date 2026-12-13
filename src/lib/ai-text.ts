import type { ComputedProject } from "./types";

export type Assistance = "explain" | "note" | "draft";

export function category(p: ComputedProject) {
  if (p.latestProgressPct === null) return "Progres fisik belum dilaporkan";
  if (p.findings.some(f => f.status === "ditinjau")) return "Bukti warga sedang ditinjau";
  if (p.findings.some(f => f.status === "terbuka")) return "Temuan warga masih menunggu jawaban desa";
  if (p.findings.some(f => f.status === "dijawab")) return "Desa sudah menjawab, menunggu tindak lanjut";
  if ((p.gapPoints ?? 0) > 0) return "Persentase dana cair lebih tinggi dari progres fisik";
  if ((p.gapPoints ?? 0) < 0) return "Progres fisik lebih tinggi dari persentase dana cair";
  return "Persentase dana cair dan progres fisik sama";
}

// Only compared within JejakDana. Never put this version in a model prompt.
export function projectVersion(p: ComputedProject) {
  return JSON.stringify([p.code,p.latestPhoto?.id,p.latestProgressPct,p.disbursedMillion,p.budgetMillion,
    p.badge,p.totalPublishedVerifications,p.validMismatchCount,
    p.findings.map(f => [f.id,f.status,f.evidenceIds,f.checkIds]),p.responses.map(r => r.id)]);
}

export function explanationFacts(p: ComputedProject) {
  const gap = p.gapPoints;
  return "Dana cair " + p.disbursedPct + "%. " + (gap == null
    ? "Desa belum melaporkan progres fisik. Selisih belum dapat dihitung."
    : "Progres fisik yang dilaporkan " + p.latestProgressPct + "%, dengan selisih " + Math.abs(gap) + " poin persentase.");
}

export function noteWarning(text: string, volume?: number) {
  const clean = text.trim();
  if (clean.length < 10 || clean.length > 280) return "Gunakan 10–280 karakter dan tulis fakta yang kamu lihat.";
  if (/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/.test(clean) || /[@<>#]|https?:|www\.|\b\w+\.(?:com|id|net|org)\b|\b(?:nama|bernama|alamat|nik|telepon|whatsapp|hp|wa|pak|bu|bapak|ibu|saudara|email|dusun|gang|desa|kelurahan|jl|rt\s*\d|rw\s*\d)\b|(?:\d[\s.()-]*){7}|[+-]?\d+[.,]\d{4,}|[\u0000-\u001f\u200b-\u200f]/i.test(clean))
    return "Hapus identitas, kontak, tautan, koordinat atau baris baru sebelum memproses.";
  const quantities = clean.match(/\d+(?:[.,]\d+)?(?=\s*(?:m\b|meter|unit|buah|titik|orang|peserta))/gi);
  if (volume != null && quantities?.some(q => Number(q.replace(",", ".")) !== volume))
    return "Ukuran dalam catatan berbeda dari isian volume. Periksa kembali keduanya sebelum memakai AI.";
  return "";
}

export function replaceRequest(draft: string, original: string, suggestion: string) {
  const marker = "Ringkasan Temuan Warga:\n";
  const line = original.split(marker)[1]?.split("\n")[0];
  if (!line || !draft.includes(marker + line + "\n") || draft.split(marker).length !== 2) return null;
  const start = line.indexOf("Mohon ");
  if (start === -1) return null;
  return draft.replace(marker + line + "\n", () => marker + line.slice(0, start) + suggestion + "\n");
}
