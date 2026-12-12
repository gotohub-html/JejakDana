import { z } from "zod";
import {
  MAX_VERIFICATION_NOTE_LENGTH,
  MIN_MISMATCH_NOTE_LENGTH,
} from "./types";

// Foto sudah dikompres di klien (target < 500 KB); 900 ribu karakter base64 kira-kira 650 KB.
export const MAX_PHOTO_DATA_URL_LENGTH = 900_000;

const photoDataUrlSchema = (requiredMessage: string) =>
  z
    .string()
    .min(10, requiredMessage)
    .max(
      MAX_PHOTO_DATA_URL_LENGTH,
      "Ukuran foto terlalu besar. Ambil ulang foto; aplikasi akan mengompresnya otomatis.",
    );

export const physicalStateSchema = z.enum([
  "belum_ada",
  "masih_dikerjakan",
  "sudah_selesai",
]);

export const mismatchReasonSchema = z.enum([
  "belum_dikerjakan",
  "progres_lebih_rendah",
  "lokasi_berbeda",
  "kualitas_kurang_baik",
]);

export const verdictSchema = z.enum(["sesuai", "tidak_sesuai"]);

export const verificationSubmitSchema = z
  .object({
    physicalState: physicalStateSchema,
    verdict: verdictSchema,
    mismatchReason: mismatchReasonSchema.optional(),
    note: z
      .string()
      .trim()
      .max(
        MAX_VERIFICATION_NOTE_LENGTH,
        `Catatan maksimal ${MAX_VERIFICATION_NOTE_LENGTH} karakter.`,
      )
      .default(""),
    photoDataUrl: photoDataUrlSchema("Foto gambaran luas wajib diambil"),
    detailPhotoDataUrl: photoDataUrlSchema("Foto detail pekerjaan wajib diambil"),
    signPresent: z.boolean({ error: "Jawab apakah papan proyek terpasang" }),
    observedVolume: z.number().min(0).max(1_000_000).optional(),
    photoHash: z
      .string()
      .regex(/^[0-9a-f]{16}$/i, "Sidik foto tidak valid")
      .default("0000000000000000"),
    detailPhotoHash: z
      .string()
      .regex(/^[0-9a-f]{16}$/i, "Sidik foto detail tidak valid")
      .optional(),
    progressUpdateId: z
      .string({
        error: "ID klaim progres wajib dikirim (gunakan null jika belum ada progres).",
      })
      .trim()
      .min(1, "ID klaim progres tidak boleh kosong.")
      .max(120)
      .nullable(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    gpsAccuracyM: z.number().min(0).max(5000),
    faceBlurApplied: z.boolean().default(true),
    simulateRateLimit: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.verdict === "tidak_sesuai" &&
      data.note.length < MIN_MISMATCH_NOTE_LENGTH
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message:
          "Tulis catatan faktual minimal 10 karakter untuk penilaian tidak sesuai.",
      });
    }
    if (data.verdict === "tidak_sesuai" && !data.mismatchReason) {
      ctx.addIssue({
        code: "custom",
        path: ["mismatchReason"],
        message: "Pilih alasan ketidaksesuaian terlebih dahulu",
      });
    }
    if (
      data.physicalState === "sudah_selesai" &&
      data.mismatchReason === "belum_dikerjakan"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["mismatchReason"],
        message:
          "Pilihan 'Sudah selesai' tidak sejalan dengan alasan 'Belum dikerjakan di lapangan'. Periksa kembali laporan Anda.",
      });
    }
    if (
      data.physicalState === "belum_ada" &&
      data.verdict === "sesuai"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["verdict"],
        message:
          "Jika di lapangan belum ada pekerjaan, periksa kembali apakah proyek benar sudah sesuai.",
      });
    }
  });

export const progressSubmitSchema = z.object({
  progressPct: z.number().int().min(0).max(100),
  caption: z.string().trim().min(8, "Tulis keterangan singkat minimal 8 karakter").max(320),
  photoDataUrl: photoDataUrlSchema("Foto progres wajib diambil"),
  photoHash: z
    .string()
    .regex(/^[0-9a-f]{16}$/i, "Sidik foto tidak valid")
    .default("0000000000000000"),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  gpsAccuracyM: z.number().min(0).max(5000),
  faceBlurApplied: z.boolean().default(true),
  decreaseReason: z.string().trim().max(300).optional(),
});

export const disbursementUpdateSchema = z.object({
  stageId: z.string().min(1),
});

export const officialResponseSchema = z.object({
  message: z
    .string()
    .trim()
    .min(15, "Tanggapan hak jawab minimal 15 karakter")
    .max(600, "Tanggapan maksimal 600 karakter"),
  photoDataUrl: photoDataUrlSchema("Foto lampiran hak jawab tidak valid").optional(),
});

export const moderationPatchSchema = z.object({
  moderation: z.enum(["terbit", "disembunyikan"]),
  moderationReason: z.string().trim().max(240).optional(),
});

export const sessionPostSchema = z.object({
  role: z.enum(["warga", "warga_baru", "perangkat_desa", "admin"]).optional(),
  email: z.string().trim().email("Masukkan alamat email yang valid").optional(),
  accessCode: z.string().trim().max(120).optional(),
});
