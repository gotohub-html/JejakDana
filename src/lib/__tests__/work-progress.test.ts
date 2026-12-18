import { describe, expect, test } from "bun:test";
import { computeProjectSummary } from "../anomaly";
import { progressSubmitSchema, verificationSubmitSchema } from "../schemas";
import { SEED_PROJECTS } from "../seed-data";
import { communitySummary, measuredProgress, parseVolume, progressDecreased, volumePct, workTarget } from "../work-progress";

const road = SEED_PROJECTS.find(p => p.code === "CM-01")!;
const target = workTarget(road)!;
const project = computeProjectSummary(road, SEED_PROJECTS);
const claim = project.latestPhoto!.id;
const photo = { photoDataUrl: "data:image/jpeg;base64,AAAA", lat: -7, lng: 110, gpsAccuracyM: 8 };
const evidence = { ...photo, progressUpdateId: claim, detailPhotoDataUrl: photo.photoDataUrl,
  physicalState: "masih_dikerjakan", verdict: "sesuai", signPresent: true };

describe("Volume kumulatif", () => {
  test("akurasi GPS di batas kuorum konsisten untuk warga dan perangkat desa", () => {
    for (const gpsAccuracyM of [99.9, 100, 100.1]) {
      const expected = gpsAccuracyM > 100 ? 101 : 100;
      expect(verificationSubmitSchema.parse({ ...evidence, gpsAccuracyM }).gpsAccuracyM).toBe(expected);
      expect(progressSubmitSchema.parse({ ...photo, caption: "Progres jalan", progressPct: 30, gpsAccuracyM }).gpsAccuracyM).toBe(expected);
    }
  });

  test("pengukuran, angka desimal dan koreksi kecil", () => {
    expect(volumePct(target, 180)).toBe(30);
    expect(measuredProgress(project.latestPhoto!)).toBe("180 m dari 600 m");
    expect(volumePct(target, 0)).toBe(0);
    expect(volumePct(target, 600)).toBe(100);
    expect(volumePct(target, parseVolume("599,9"))).toBe(99);
    expect(progressDecreased(project.latestPhoto, 30, 179.5)).toBe(true);
    expect(progressDecreased(project.latestPhoto, 30, 180)).toBe(false);
  });

  test("menolak angka rusak, volume berlebih dan pecahan untuk satuan utuh", () => {
    for (const input of ["", "-5", "1.2.3", "1,2,5", "0.1234", "601", "1e2"]) {
      expect(volumePct(target, parseVolume(input))).toBeNull();
    }
    const points = workTarget({ targetUnit: "titik", targetVolume: 20 })!;
    expect(volumePct(points, 2.5)).toBeNull();
    expect(volumePct(points, 2)).toBe(10);
    expect(workTarget({ targetUnit: "unit", targetVolume: 1 })).toBeNull();
    expect(workTarget({ targetUnit: "m", targetVolume: null })).toBeNull();
  });

  test("hanya satu metode progres per kiriman", () => {
    const data = { ...photo, caption: "Panjang yang sudah dicor." };
    expect(progressSubmitSchema.safeParse(data).success).toBe(false);
    expect(progressSubmitSchema.safeParse({ ...data, completedVolume: 0 }).success).toBe(true);
    expect(progressSubmitSchema.safeParse({ ...data, progressPct: 60 }).success).toBe(true);
    expect(progressSubmitSchema.safeParse({ ...data, completedVolume: 1, progressPct: 60 }).success).toBe(false);
  });
});

describe("Cek ulang warga", () => {
  const report = (id: string, observedVolume: number) => ({
    ...project.publicVerifications[0]!, progressUpdateId: claim, id, observedVolume, detailPhotoUrl: "detail-" + id,
  });
  test("temuan, pilihan dan kedua foto harus dikirim bersama", () => {
    const peer = { ...evidence, peerVerificationId: "awal", peerVerdict: "berbeda" };
    expect(verificationSubmitSchema.safeParse(peer).success).toBe(true);
    for (const key of ["peerVerificationId", "peerVerdict", "photoDataUrl", "detailPhotoDataUrl"]) {
      expect(verificationSubmitSchema.safeParse({ ...peer, [key]: undefined }).success).toBe(false);
    }
  });

  test("hanya laporan terbaru yang memenuhi syarat masuk hitungan", () => {
    const reply = { ...report("dua", 120), peerVerificationId: "awal", peerVerdict: "berbeda" as const };
    const reports = [
      report("awal", 90), reply,
      { ...reply, id: "baru", accountAgeDays: 6 },
      { ...reply, id: "gps", lowAccuracy: true },
      { ...reply, id: "lokasi", withinGeofence: false },
      { ...reply, id: "lama", progressUpdateId: "lama" },
      { ...reply, id: "sembunyi", moderation: "disembunyikan" as const },
    ];
    const pending = communitySummary(reports, claim, target);
    expect(pending.count).toBe(2);
    expect(pending.peers.get("awal")?.berbeda).toBe(1);
    expect(pending.median).toBeNull();
    const enough = [...reports, report("tiga", 600)];
    expect(communitySummary(enough, claim, target).pct).toBe(20);
    expect(communitySummary([...enough, report("empat", 150)], claim, target).median).toBe(135);
    expect(communitySummary(enough, "berikutnya", target).count).toBe(0);
    expect(project.latestProgressPct).toBe(30);
    expect(project.validMismatchCount).toBe(0);
    expect(communitySummary(project.publicVerifications, claim, target).count).toBe(0);
  });
});
