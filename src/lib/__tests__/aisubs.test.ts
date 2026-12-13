import { test, expect } from "bun:test";
import { category, explanationFacts, noteWarning, projectVersion, replaceRequest } from "../ai-text";
import { askAISubs, safeSuggestion } from "../aisubs";
import { buildLaporDraft, computeProjectSummary } from "../anomaly";
import { SEED_PROJECTS } from "../seed-data";

const project = computeProjectSummary(SEED_PROJECTS[0]!, SEED_PROJECTS);
const output = (text: string) => JSON.stringify({text});
const note = "saya belum melihat papan proyek di lokasi";
const request = "Mohon penjelasan tentang hasil pemeriksaan jalan.";

test("F05 memakai angka aplikasi dan membedakan data kosong dari nol", () => {
  expect(explanationFacts(project)).toContain("40 poin");
  const empty = { ...project, latestProgressPct: null, gapPoints: null };
  expect(explanationFacts(empty)).toContain("belum dapat dihitung");
  expect(category(empty)).toBe("Progres fisik belum dilaporkan");
  expect(projectVersion(project) === projectVersion({...project, responses: []})).toBe(false);
  expect(safeSuggestion("explain",category(empty),output("Pekerjaan belum dimulai."))).toBeNull();
});

test("F08 hanya mengganti permohonan yang masih utuh", () => {
  const original = buildLaporDraft(project, "https://example.test");
  const edited = "Catatan warga\n" + original;
  const next = replaceRequest(edited, original, request)!;
  expect(next).toContain("Catatan warga");
  expect(next).toContain("Terdapat penilaian warga");
  expect(next).toContain(request);
  expect(next).toContain("https://example.test/proyek/CM-01");
  expect(replaceRequest(next, original, request)).toBeNull();
});

test("F10 menolak data sensitif dan ukuran yang tidak cocok", () => {
  for (const text of ["hubungi 081234567890", "Alamat rumah saya", "hubungi a@example.org", "Pak Budi melapor", "koordinat -7.12345"]) {
    expect(noteWarning(text).length > 0).toBe(true);
  }
  expect(noteWarning("Jalan sekitar 90 meter", 120).length > 0).toBe(true);
  expect(noteWarning("Jalan sekitar 90 meter", 90)).toBe("");
});

test("F10 mempertahankan negasi, perkiraan dan satuan", () => {
  expect(safeSuggestion("note",note,output("Papan proyek tidak dipasang."))).toBeNull();
  expect(safeSuggestion("note",note,output("Saya belum melihat papan proyek di lokasi."))).toBe("Saya belum melihat papan proyek di lokasi.");
  for (const text of ["Jalan 90 meter.", "Jalan sekitar 100 meter.", "Jalan sekitar 90 unit."]) {
    expect(safeSuggestion("note","jalan sekitar 90 meter",output(text))).toBeNull();
  }
});

test("jawaban cacat, tuduhan, tautan dan nominal buatan ditolak", () => {
  for (const raw of ["not json", null, output("Mohon usut korupsi."), output("Mohon lihat https://example.com"), output("Mohon jelaskan 85% dana.")]) {
    expect(safeSuggestion("draft",category(project),raw)).toBeNull();
  }
});

test("AISubs menerima kategori saja untuk draf dan kegagalan tidak menghasilkan teks", async () => {
  const mock = async (url: string, init: RequestInit) => {
    expect(url).toBe("https://api.aisubs.id/v1/chat/completions");
    const body = JSON.parse(String(init.body));
    expect(body.messages[1].content).toBe(JSON.stringify({kategori: category(project)}));
    return Response.json({choices:[{message:{content: output(request)}}]});
  };
  expect(await askAISubs("draft",category(project),mock as typeof fetch)).toBe(request);
  expect(await askAISubs("draft","uji",(async () => new Response(null,{status:503})) as typeof fetch)).toBeNull();
});
