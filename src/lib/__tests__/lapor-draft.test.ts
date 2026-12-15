import { expect, test } from "bun:test";
import { loadDraft, resetDraft, restoreDraft } from "../lapor-draft";

const initial = "Ringkasan proyek terbaru";
const edited = "Suntingan warga";

test("pemulihan draf yang sumbernya cocok tetap mengizinkan ekspor", () => {
  const editor = loadDraft(initial, edited, initial);
  const reset = resetDraft(editor, initial);
  expect(reset.text).toBe(initial);
  expect(restoreDraft(reset)).toEqual({ text: edited, stale: false });
  expect(restoreDraft(resetDraft(reset, initial))).toEqual(editor);
});

test("sumber lama atau hilang tetap perlu diperiksa setelah reset dan pemulihan", () => {
  for (const source of ["Ringkasan lama", null]) {
    const editor = loadDraft(initial, edited, source);
    const reset = resetDraft(editor, initial);
    expect(editor.stale).toBe(true);
    expect(reset.stale).toBe(false);
    expect(restoreDraft(reset)).toEqual({ text: edited, stale: true });
  }
});

test("perubahan saat pemeriksaan ekspor berlaku juga untuk suntingan yang dipulihkan", () => {
  const reset = resetDraft(loadDraft(initial, edited, initial), initial);
  const changed = { ...reset, stale: true };
  expect(restoreDraft(changed)).toEqual({ text: edited, stale: true });
  expect(restoreDraft(resetDraft(changed, initial))).toEqual({ text: edited, stale: true });
});

test("draf kosong dibedakan dari tab baru tanpa suntingan", () => {
  const clean = loadDraft(initial, null, null);
  expect(clean).toEqual({ text: initial, stale: false });
  expect(resetDraft(clean, initial).undo).toBeUndefined();
  const empty = loadDraft(initial, "", initial);
  expect(restoreDraft(resetDraft(empty, initial))).toEqual({ text: "", stale: false });
});
