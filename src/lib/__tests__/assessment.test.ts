import { test, expect } from "bun:test";
import { assessmentIssue } from "../assessment";

const ready = { photosReady: true, physicalState: "masih_dikerjakan", signPresent: false,
  invalidVolume: false, verdict: "tidak_sesuai", mismatchReason: "progres_lebih_rendah",
  note: "1234567890", peerPending: false, resolution: null };

test("papan, alasan dan catatan diperiksa berurutan", () => {
  expect(assessmentIssue({...ready, signPresent: null, mismatchReason: null})).toContain("papan");
  expect(assessmentIssue({...ready, mismatchReason: null})).toContain("alasan");
  expect(assessmentIssue({...ready, note: " 123456789 "})).toContain("10 karakter");
  expect(assessmentIssue(ready)).toBeNull();
  expect(assessmentIssue({...ready, verdict: "sesuai", mismatchReason: null, note: ""})).toBeNull();
});
test("foto, volume, cek ulang dan perbaikan tidak boleh dilewati", () => {
  expect(assessmentIssue({...ready, photosReady: false})).toContain("foto");
  expect(assessmentIssue({...ready, invalidVolume: true})).toContain("volume");
  expect(assessmentIssue({...ready, peerPending: true})).toContain("cek ulang");
  expect(assessmentIssue({...ready, resolution: "pending"})).toContain("perbaikan");
  expect(assessmentIssue({...ready, resolution: "teratasi"})).toContain("kondisi");
});
