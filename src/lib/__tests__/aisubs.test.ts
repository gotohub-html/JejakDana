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

test("F10 menolak pertukaran fakta, penghilangan dan penambahan pengamatan", () => {
  const cases = [
    ["Dinding retak, lantai utuh.", "Dinding utuh, lantai retak."],
    ["Jalan rusak, saluran bersih.", "Jalan bersih, saluran rusak."],
    ["Papan proyek rusak dan jalan berlubang.", "Papan proyek rusak."],
    ["Jalan rusak, jalan berlubang.", "Jalan rusak, berlubang."],
    ["Dinding retak.", "Bagian jalan terlihat retak."],
    ["Jalan belum rata.", "Jalan belum, rata."],
    ["Papan proyek ada. Jalan belum dicor.", "Papan proyek ada jalan. Belum dicor."],
    ["Jalan rusak sedikit, sisinya rata.", "Jalan rusak, sedikit sisinya rata."],
    ["Jalan rusak di dua titik.", "Jalan rusak di dua. Titik."],
    ["...........", "..........."],
    ["Jalan sekitar 10,5 m.", "Jalan sekitar 105 m."],
    ["Lubang di km 2-3.", "Lubang di km 2 3."],
    ["Panjang jalan < 20 m.", "Panjang jalan 20 m."],
    ["Air sudah mengalir?", "Air sudah mengalir."],
  ] as const;
  for (const [input, suggestion] of cases) {
    expect(safeSuggestion("note", input, output(suggestion))).toBeNull();
  }
});

test("F10 menerima kapitalisasi, tanda baca dan kepanjangan singkatan yang setara", () => {
  const cases = [
    ["jalan yg dicor blm rata", "Jalan yang dicor belum rata."],
    ["saya tdk melihat papan proyek", "Saya tidak melihat papan proyek."],
    ["jalan sdh dicor tetapi blm rata", "Jalan sudah dicor, tetapi belum rata."],
    ["sekitar 90m sudah dicor sisanya masih tanah", "Sekitar 90 meter sudah dicor, sisanya masih tanah."],
    ["retak 2,5 cm di dinding", "Retak 2,5 cm di dinding."],
  ] as const;
  for (const [input, suggestion] of cases) {
    expect(safeSuggestion("note", input, output(suggestion))).toBe(suggestion);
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
