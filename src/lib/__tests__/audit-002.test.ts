import { describe, expect, test } from "bun:test";
import { verifyStaffAccessCode } from "../auth";
import { isIllustrationPhoto } from "../illustration";
import { MAX_PHOTO_DATA_URL_LENGTH, verificationSubmitSchema } from "../schemas";

const photo = "data:image/jpeg;base64,AAAA";
const base = {
  physicalState: "masih_dikerjakan",
  verdict: "sesuai",
  photoDataUrl: photo,
  detailPhotoDataUrl: photo,
  signPresent: true,
  lat: -7.05,
  lng: 110.43,
  gpsAccuracyM: 9,
};

describe("verificationSubmitSchema", () => {
  test("menerima dua foto dan jawaban papan proyek", () => {
    expect(verificationSubmitSchema.safeParse(base).success).toBe(true);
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
});

describe("kode petugas", () => {
  test("ditolak saat kode server belum diatur atau salah", () => {
    const saved = process.env.JEJAKDANA_STAFF_CODE;
    delete process.env.JEJAKDANA_STAFF_CODE;
    expect(verifyStaffAccessCode("apa-saja")).toBe(false);
    process.env.JEJAKDANA_STAFF_CODE = "kode-benar";
    expect(verifyStaffAccessCode("kode-salah")).toBe(false);
    expect(verifyStaffAccessCode("kode-benar")).toBe(true);
    if (saved === undefined) delete process.env.JEJAKDANA_STAFF_CODE;
    else process.env.JEJAKDANA_STAFF_CODE = saved;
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
      { id: "x", display_name: label, role_label: "Warga", email: "a@b.id", created_at: "2026-12-01T00:00:00Z" },
      now,
    );
    expect(user.role).toBe("warga");
    expect(user.accountAgeDays).toBe(9);
  });
});
