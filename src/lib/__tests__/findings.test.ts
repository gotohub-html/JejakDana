import { describe, expect, test } from "bun:test";
import { buildLaporDraft, computeProjectSummary } from "../anomaly";
import { SEED_PROJECTS } from "../seed-data";
import { claimTarget, parseVolume, volumePct, workTarget } from "../work-progress";
import type { ProjectRecord } from "../types";

const road = SEED_PROJECTS.find(p => p.code === "CM-01")!;
const first = road.progressUpdates[1]!;
const next = { ...first, id: "new", photoHash: "0000000000000000", capturedAtIso: "2026-12-01T00:00:00Z" };
const votes = road.verifications.slice(0, 3).map(v => ({ ...v, detailPhotoUrl: "detail-" + v.id, progressUpdateId: first.id }));
const origin = { id: "case-1", claimId: first.id, openedAt: votes[2]!.createdAtIso };

function summarize(patch: Partial<ProjectRecord> = {}) {
  const project = {
    ...road, findingOrigins: [], progressUpdates: [first, next], verifications: votes, responses: [],
    disbursements: [{ ...road.disbursements[0]!, amountMillion: 126 }], ...patch,
  };
  return computeProjectSummary(project, [project]);
}

describe("Tindak lanjut antarputaran", () => {
  test("pembaruan tanpa perubahan maupun progres 100% tidak menutup temuan lama", () => {
    for (const value of [30, 100]) {
      const p = summarize({ progressUpdates: [first, { ...next, progressPct: value }] });
      expect(p.validMismatchCount).toBe(0);
      expect(p.totalPublishedVerifications).toBe(0);
      expect(p.badge).toBe("perlu_tindak_lanjut");
      expect(p.findings.length).toBe(1);
      expect(p.findings[0]?.claimId).toBe(first.id);
      expect(p.findings[0]?.legacyCount).toBe(0);
      expect(p.publicVerifications.some(v => v.countedForRedBadge)).toBe(false);
      expect(buildLaporDraft(p, "https://example.test")).toContain("menunggu jawaban desa");
    }
  });

  test("dua putaran yang memenuhi syarat punya bukti dan jawaban terpisah", () => {
    const current = votes.map(v => ({ ...v, id: "new-" + v.id, progressUpdateId: next.id }));
    const p = summarize({
      verifications: [...votes, ...current],
      findingOrigins: [origin, { ...origin, id: "case-2", claimId: next.id }],
      responses: [{ ...road.responses[0]!, findingId: origin.id }],
    });
    expect(p.findings.length).toBe(2);
    expect(p.validMismatchCount).toBe(3);
    const old = p.findings.find(f => f.claimId === first.id)!;
    const latest = p.findings.find(f => f.claimId === next.id)!;
    expect(old.status).toBe("dijawab");
    expect(latest.status).toBe("terbuka");
    expect(old.evidenceIds.join(",")).toBe(votes.map(v => v.id).join(","));
    expect(latest.evidenceIds.join(",")).toBe(current.map(v => v.id).join(","));
    const draft = buildLaporDraft(p, "https://example.test");
    expect(draft).toContain("https://example.test/proyek/CM-01#temuan-warga-case-1");
    expect(draft).toContain("https://example.test/proyek/CM-01#temuan-warga-case-2");
  });

  test("dua suara lama dan satu suara baru tidak digabung", () => {
    const p = summarize({ verifications: votes.map((v,i) => i === 2 ? { ...v, progressUpdateId: next.id } : v) });
    expect(p.validMismatchCount).toBe(1);
    expect(p.findings.length).toBe(0);
    expect(buildLaporDraft(p, "https://example.test")).toContain("DRAF PERMINTAAN KLARIFIKASI");
  });

  test("temuan sebelum foto pertama tetap dapat ditelusuri", () => {
    const p = summarize({ verifications: votes.map(v => ({ ...v, progressUpdateId: null })) });
    expect(p.findings[0]?.claimId).toBeNull();
    expect(p.badge).toBe("perlu_tindak_lanjut");
    expect(p.validMismatchCount).toBe(0);
  });

  test("hanya jawaban terkait mengubah status dan moderasi tidak membuka bukti tersembunyi", () => {
    const response = { ...road.responses[0]!, findingId: origin.id };
    const data = { findingOrigins: [origin], responses: [response] };
    expect(summarize({ ...data, responses: road.responses }).findings[0]?.status).toBe("terbuka");
    expect(summarize(data).findings[0]?.status).toBe("dijawab");
    expect(summarize(data).badge).toBe("perlu_tindak_lanjut");
    const reviewed = summarize({ ...data, verifications: votes.map((v,i) =>
      i ? v : { ...v, moderation: "disembunyikan" }) });
    expect(reviewed.findings[0]?.status).toBe("ditinjau");
    expect(reviewed.findings[0]?.evidenceIds.includes(votes[0]!.id)).toBe(false);
    expect(reviewed.badge).toBe("perlu_dicek");
  });

  test("target laporan lama dipertahankan, input ambigu dan satuan tanpa bobot dihindari", () => {
    expect(volumePct(claimTarget(summarize({ targetVolume: 900 }))!, 90)).toBe(15);
    expect(parseVolume("1.000")).toBe(undefined);
    expect(parseVolume("1,000")).toBe(1);
    expect(workTarget(SEED_PROJECTS.find(p => p.code === "CM-08"))).toBeNull();
    expect(workTarget(SEED_PROJECTS.find(p => p.code === "CM-04"))).toBeNull();
  });

  test("akurasi buruk dan foto berulang mencegah lencana hijau", () => {
    expect(summarize({ verifications: [], progressUpdates: [{ ...first, gpsAccuracyM: 200 }] }).badge).toBe("perlu_dicek");
    expect(summarize({ verifications: [], progressUpdates: [first, { ...next, photoHash: first.photoHash }] }).badge).toBe("perlu_dicek");
    expect(summarize({ verifications: [], progressUpdates: [first] }).badge).toBe("terverifikasi_lokasi");
  });
});
