interface SectionBounds {
  readonly id: string;
  readonly top: number;
  readonly bottom: number;
}

export function currentProjectSection(
  sections: readonly SectionBounds[],
  anchorTop: number,
  atBottom: boolean,
  targetId: string,
) {
  let active = sections[0];
  if (!active) return "bukti-foto";

  // Two columns can start at the same height. A link identifies which one was requested.
  const target = sections.find(section => section.id === targetId);
  if (target && (Math.abs(target.top - anchorTop) <= 2 || (atBottom && target.top >= anchorTop))) {
    return target.id;
  }
  for (const section of sections) {
    if (atBottom ? section.bottom > active.bottom + 2
      : section.top <= anchorTop + 2 && section.top > active.top + 2) {
      active = section;
    }
  }
  return active.id;
}
