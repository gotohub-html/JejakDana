interface DraftSnapshot {
  readonly text: string;
  readonly stale: boolean;
}

export interface DraftEditor extends DraftSnapshot {
  readonly undo?: DraftSnapshot;
}

export function loadDraft(initial: string, saved: string | null, source: string | null): DraftEditor {
  return { text: saved ?? initial, stale: saved !== null && source !== initial };
}

export function resetDraft(editor: DraftEditor, initial: string): DraftEditor {
  const { text, stale, undo } = editor;
  // A second reset must keep the edits from before the first one.
  if (text === initial && !stale) return editor;
  const previous = text === initial && undo ? restoreDraft(editor) : { text, stale };
  return { text: initial, stale: false, undo: previous };
}

export function restoreDraft(editor: DraftEditor): DraftEditor {
  if (!editor.undo) return editor;
  // The project may have changed during an export check after the reset.
  return { text: editor.undo.text, stale: editor.undo.stale || editor.stale };
}
