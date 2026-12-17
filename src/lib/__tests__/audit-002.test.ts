import { describe, expect, test } from "bun:test";
import { verifyStaffAccessCode } from "../auth";
import { isIllustrationPhoto } from "../illustration";
import {
  MAX_PHOTO_DATA_URL_LENGTH,
  officialResponseSchema,
  verificationSubmitSchema,
} from "../schemas";
import { MAX_VERIFICATION_NOTE_LENGTH } from "../types";

const photo = "data:image/jpeg;base64,AAAA";
const base = {
  physicalState: "masih_dikerjakan",
  verdict: "sesuai",
  photoDataUrl: photo,
  detailPhotoDataUrl: photo,
  signPresent: true,
  progressUpdateId: null as string | null,
  lat: -7.05,
  lng: 110.43,
  gpsAccuracyM: 9,
};

describe("verificationSubmitSchema", () => {
  test("menerima dua foto, jawaban papan proyek, dan progressUpdateId null atau string", () => {
    expect(verificationSubmitSchema.safeParse(base).success).toBe(true);
    expect(
      verificationSubmitSchema.safeParse({
        ...base,
        progressUpdateId: "prog-cm01-2",
      }).success,
    ).toBe(true);
  });

  test("menolak bila progressUpdateId tidak dikirim (undefined) atau string kosong", () => {
    const { progressUpdateId: _p, ...missingClaim } = base;
    expect(verificationSubmitSchema.safeParse(missingClaim).success).toBe(false);
    expect(
      verificationSubmitSchema.safeParse({ ...base, progressUpdateId: "   " }).success,
    ).toBe(false);
  });

  test("menolak tanpa foto detail atau jawaban papan", () => {
    const { detailPhotoDataUrl: _d, ...noDetail } = base;
    const { signPresent: _s, ...noSign } = base;
    expect(verificationSubmitSchema.safeParse(noDetail).success).toBe(false);
    expect(verificationSubmitSchema.safeParse(noSign).success).toBe(false);
  });

  test("menolak foto di atas batas ukuran", () => {
    const big = `data:image/jpeg;base64,${"A".repeat(MAX_PHOTO_DATA_URL_LENGTH)}`;
    expect(verificationSubmitSchema.safeParse({ ...base, photoDataUrl: big }).success).toBe(false);
  });

  test("F10 mewajibkan catatan 10..280 karakter untuk tidak_sesuai dan membatasi 280 karakter", () => {
    const mismatchBase = {
      ...base,
      verdict: "tidak_sesuai" as const,
      mismatchReason: "kualitas_kurang_baik" as const,
    };

    expect(
      verificationSubmitSchema.safeParse({ ...mismatchBase, note: "   pendek " }).success,
    ).toBe(false);
    expect(
      verificationSubmitSchema.safeParse({
        ...mismatchBase,
        note: "Panjang jalan dicor hanya 120 meter di sisi barat.",
        detailPhotoHash: "1122334455667788",
        progressUpdateId: "prog-cm01-1",
      }).success,
    ).toBe(true);
    expect(
      verificationSubmitSchema.safeParse({
        ...base,
        note: "x".repeat(MAX_VERIFICATION_NOTE_LENGTH + 1),
      }).success,
    ).toBe(false);
  });
});

describe("officialResponseSchema F14", () => {
  test("menerima tanggapan tanpa foto maupun dengan foto opsional", () => {
    expect(
      officialResponseSchema.safeParse({
        message: "Pekerjaan lanjutan dilanjutkan minggu ini sesuai jadwal.",
      }).success,
    ).toBe(true);

    expect(
      officialResponseSchema.safeParse({
        message: "Pekerjaan lanjutan dilanjutkan minggu ini sesuai jadwal.",
        photoDataUrl: photo,
      }).success,
    ).toBe(true);

    const tooBig = `data:image/jpeg;base64,${"A".repeat(MAX_PHOTO_DATA_URL_LENGTH)}`;
    expect(
      officialResponseSchema.safeParse({
        message: "Pekerjaan lanjutan dilanjutkan minggu ini sesuai jadwal.",
        photoDataUrl: tooBig,
      }).success,
    ).toBe(false);
  });
});

describe("kode petugas", () => {
  test("ditolak saat kode server belum diatur, sama, atau salah peran", () => {
    const savedOfficial = process.env.JEJAKDANA_OFFICIAL_CODE;
    const savedAdmin = process.env.JEJAKDANA_ADMIN_CODE;

    delete process.env.JEJAKDANA_OFFICIAL_CODE;
    delete process.env.JEJAKDANA_ADMIN_CODE;
    expect(verifyStaffAccessCode("apa-saja", "perangkat_desa")).toBe(false);
    expect(verifyStaffAccessCode("apa-saja", "admin")).toBe(false);

    process.env.JEJAKDANA_OFFICIAL_CODE = "kode-desa-unik";
    process.env.JEJAKDANA_ADMIN_CODE = "kode-admin-unik";
    expect(verifyStaffAccessCode("kode-salah", "perangkat_desa")).toBe(false);
    expect(verifyStaffAccessCode("kode-desa-unik", "perangkat_desa")).toBe(true);
    expect(verifyStaffAccessCode("kode-desa-unik", "admin")).toBe(false);
    expect(verifyStaffAccessCode("kode-admin-unik", "admin")).toBe(true);
    expect(verifyStaffAccessCode("kode-admin-unik", "perangkat_desa")).toBe(false);

    if (savedOfficial === undefined) delete process.env.JEJAKDANA_OFFICIAL_CODE;
    else process.env.JEJAKDANA_OFFICIAL_CODE = savedOfficial;
    if (savedAdmin === undefined) delete process.env.JEJAKDANA_ADMIN_CODE;
    else process.env.JEJAKDANA_ADMIN_CODE = savedAdmin;
  });
});

test("foto seed di /images ditandai ilustrasi", () => {
  expect(isIllustrationPhoto("/images/road-concrete.png")).toBe(true);
  expect(isIllustrationPhoto("https://x.supabase.co/storage/v1/object/public/a.jpg")).toBe(false);
});

describe("login email warga", () => {
  test("redirect hanya ke path internal", async () => {
    const { safeNextPath } = await import("../auth");
    expect(safeNextPath("/proyek/CM-01/cek")).toBe("/proyek/CM-01/cek");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });

  test("profil email selalu warga dengan label anonim dan usia akun", async () => {
    const { anonymousCitizenLabel, profileRowToUser } = await import("../auth");
    const label = anonymousCitizenLabel("3f9a2c10-0000-4000-8000-000000000000");
    expect(label).toBe("Warga #3F9A2");
    const now = Date.parse("2026-12-10T00:00:00Z");
    const user = profileRowToUser(
      { id: "3f9a2c10-0000-4000-8000-000000000000", display_name: "Nama pribadi", role_label: "Warga", email: "a@b.id", created_at: "2026-12-01T00:00:00Z" },
      now,
    );
    expect(user.role).toBe("warga");
    expect(user.name).toBe(label);
    expect(user.accountAgeDays).toBe(9);
  });
});
