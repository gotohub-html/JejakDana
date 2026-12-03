export function HeroArchitecturalOverlays() {
  return (
    <>
      {/* Subtle architectural vertical grid lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-10 z-10 hidden w-px bg-[#D9D9D9]/65 lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[46%] z-10 hidden w-px bg-[#D9D9D9]/55 lg:block"
      />

      {/* Top seam cascade aligned to 46% canvas-to-photo split on 40px grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[46%] top-0 z-10 hidden lg:block"
      >
        {/* Row 0 (h-20 matching header height) */}
        <div className="absolute left-0 top-0 h-20 w-10 bg-[#2F6E38]" />
        <div className="absolute left-10 top-0 h-20 w-10 bg-[#4E9A47]" />
        <div className="absolute left-20 top-0 h-20 w-10 bg-[#6DB46F]/60" />
        <div className="absolute -left-10 top-10 hidden h-10 w-10 bg-[#DFE9DB]/85 xl:block" />

        {/* Row 2 (top-20, h-10) */}
        <div className="absolute left-0 top-20 h-10 w-10 bg-[#4E9A47]/42" />
        <div className="absolute left-10 top-20 h-10 w-10 bg-[#6DB46F]/28" />
        <div className="absolute -left-10 top-20 hidden h-10 w-10 bg-[#E6EBE2]/90 xl:block" />

        {/* Row 3 (top-[120px], h-10) */}
        <div className="absolute left-0 top-[120px] h-10 w-10 bg-[#6DB46F]/22" />
      </div>

      {/* Left edge architectural staircase anchored flush to bottom-left */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-10 hidden lg:block"
      >
        {/* Column 0 (left-0, w-10) */}
        <div className="absolute bottom-0 left-0 h-20 w-10 bg-[#18412A]" />
        <div className="absolute bottom-20 left-0 h-20 w-10 bg-[#4E9A47]" />
        <div className="absolute bottom-40 left-0 h-[120px] w-10 bg-[#0B1F3B]" />
        <div className="absolute bottom-[280px] left-0 h-10 w-10 bg-[#DFE9DB]" />

        {/* Column 1 (left-10, w-10, 2xl only so 80px margin stays clear) */}
        <div className="absolute bottom-0 left-10 hidden h-10 w-10 bg-[#2F6E38]/70 2xl:block" />
        <div className="absolute bottom-[200px] left-10 hidden h-10 w-10 bg-[#E4ECE1]/80 2xl:block" />
      </div>

      {/* Bottom-right photo corner cluster tucked behind scroll indicator */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 z-10 hidden lg:block"
      >
        <div className="absolute bottom-0 right-0 h-10 w-10 bg-[#2F6E38]/55" />
        <div className="absolute bottom-0 right-10 h-10 w-10 bg-[#4E9A47]/35" />
        <div className="absolute bottom-10 right-0 h-10 w-10 bg-[#6DB46F]/28" />
      </div>
    </>
  );
}

export function TreemapHairlines() {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[5.5%] hidden w-px bg-[#DFDFD7]/80 lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[39%] hidden w-px bg-[#DFDFD7]/80 lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[71%] hidden w-px bg-[#DFDFD7]/80 lg:block"
      />
    </>
  );
}

export function TreemapSectionEdgeBlocks() {
  return (
    <>
      {/* Top-right corner over grayscale village photo (stays above 96px section padding) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 z-0 hidden max-h-[80px] lg:block"
      >
        <div className="absolute right-0 top-0 h-10 w-20 bg-[#2F6E38]/55" />
        <div className="absolute right-20 top-0 h-10 w-10 bg-[#4E9A47]/38" />
        <div className="absolute right-[120px] top-0 h-10 w-10 bg-[#6DB46F]/22" />
        <div className="absolute right-0 top-10 h-10 w-10 bg-[#4E9A47]/45" />
        <div className="absolute right-10 top-10 h-10 w-10 bg-[#B6D7B2]/32" />
      </div>

      {/* Bottom-right outer margin anchor (max 40px tall so TreemapPixelBlocks never overlaps) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 z-0 hidden max-h-[40px] lg:block"
      >
        <div className="absolute bottom-0 right-0 h-10 w-20 bg-[#2F6E38]/68" />
        <div className="absolute bottom-0 right-20 h-10 w-10 bg-[#4E9A47]/48" />
      </div>

      {/* Bottom-left faint sage anchor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-0 hidden max-h-[80px] lg:block"
      >
        <div className="absolute bottom-0 left-0 h-10 w-20 bg-[#DFE9DB]/90" />
        <div className="absolute bottom-0 left-20 h-10 w-10 bg-[#E8EFE5]" />
        <div className="absolute bottom-10 left-0 h-10 w-10 bg-[#CEDECA]/70" />
      </div>
    </>
  );
}

export function TreemapPixelBlocks() {
  return (
    <>
      {/* Top-left staircase peeking cleanly behind the Navy card on 40px grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-10 z-0 hidden lg:block"
      >
        <div className="absolute left-0 top-0 h-10 w-20 bg-[#4E9A47]/45" />
        <div className="absolute left-20 top-0 h-10 w-20 bg-[#6DB46F]/32" />
        <div className="absolute left-0 top-10 h-10 w-10 bg-[#2F6E38]/35" />
        <div className="absolute left-0 top-20 h-20 w-10 bg-[#B6D7B2]/45" />
      </div>

      {/* Bottom-right framing blocks protruding cleanly behind the Treemap card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 right-0 z-0 hidden lg:block"
      >
        <div className="absolute bottom-0 right-0 h-10 w-20 bg-[#4E9A47]/48" />
        <div className="absolute bottom-0 right-20 h-10 w-20 bg-[#2F6E38]/55" />
        <div className="absolute bottom-10 right-0 h-10 w-10 bg-[#6DB46F]/32" />
      </div>
    </>
  );
}

export function MapPixelBlocks() {
  return (
    <>
      {/* Bottom-left outer sage corner anchor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-0 hidden max-h-[80px] lg:block"
      >
        <div className="absolute bottom-0 left-0 h-10 w-20 bg-[#DFE9DB]/90" />
        <div className="absolute bottom-0 left-20 h-10 w-10 bg-[#E8EFE5]" />
        <div className="absolute bottom-10 left-0 h-10 w-10 bg-[#CEDECA]/70" />
      </div>

      {/* Bottom-right outer corner accent strictly below zoom controls */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 z-0 hidden max-h-[80px] lg:block"
      >
        <div className="absolute bottom-0 right-0 h-10 w-20 bg-[#18412A]/85" />
        <div className="absolute bottom-0 right-20 h-10 w-20 bg-[#2F6E38]/75" />
        <div className="absolute bottom-0 right-40 h-10 w-10 bg-[#4E9A47]/62" />
        <div className="absolute bottom-10 right-0 h-10 w-10 bg-[#4E9A47]/65" />
        <div className="absolute bottom-10 right-10 h-10 w-10 bg-[#6DB46F]/38" />
      </div>
    </>
  );
}

export function ListPixelBlocks() {
  return (
    <>
      {/* Top-right compact seam continuation (2xl+ only so search bar stays clear at 1024px-1440px) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 z-0 hidden h-[80px] w-[120px] 2xl:block"
      >
        <div className="absolute right-0 top-0 h-10 w-20 bg-[#18412A]/80" />
        <div className="absolute right-20 top-0 h-10 w-10 bg-[#2F6E38]/65" />
        <div className="absolute right-0 top-10 h-10 w-10 bg-[#2F6E38]/55" />
        <div className="absolute right-10 top-10 h-10 w-10 bg-[#6DB46F]/35" />
      </div>

      {/* Mid-right architectural edge spine */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-[40%] z-0 hidden lg:block"
      >
        <div className="absolute right-0 top-0 h-20 w-10 bg-[#4E9A47]/75" />
        <div className="absolute right-0 top-20 h-10 w-10 bg-[#6DB46F]/50" />
        <div className="absolute right-0 top-[120px] h-10 w-10 bg-[#B6D7B2]/65" />
        <div className="absolute right-0 top-40 h-20 w-10 bg-[#E4E4DC]" />
        <div className="absolute right-10 top-10 hidden h-10 w-10 bg-[#DFE9DB]/75 xl:block" />
      </div>

      {/* Bottom-left 10-tile modular staircase */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-0 hidden lg:block"
      >
        <div className="absolute bottom-0 left-0 h-10 w-20 bg-[#18412A]/90" />
        <div className="absolute bottom-0 left-20 h-10 w-20 bg-[#2F6E38]/85" />
        <div className="absolute bottom-0 left-40 h-10 w-20 bg-[#4E9A47]/72" />
        <div className="absolute bottom-0 left-[240px] h-10 w-10 bg-[#6DB46F]/48" />
        <div className="absolute bottom-10 left-0 h-10 w-10 bg-[#2F6E38]/75" />
        <div className="absolute bottom-10 left-10 h-10 w-10 bg-[#4E9A47]/52" />
        <div className="absolute bottom-10 left-20 h-10 w-10 bg-[#B6D7B2]/55" />
        <div className="absolute bottom-20 left-0 h-10 w-10 bg-[#6DB46F]/45" />
        <div className="absolute bottom-20 left-10 h-10 w-10 bg-[#DFE9DB]/85" />
        <div className="absolute bottom-[120px] left-0 h-10 w-10 bg-[#DFE9DB]/70" />
      </div>
    </>
  );
}

export function ProofPixelBlocks() {
  return (
    <>
      {/* Top-left subtle echo of Section 04 bottom-left staircase */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-10 hidden lg:block"
      >
        <div className="absolute left-0 top-0 h-10 w-20 bg-[#4E9A47]/38" />
        <div className="absolute left-20 top-0 h-10 w-10 bg-[#B6D7B2]/55" />
        <div className="absolute left-0 top-10 h-10 w-10 bg-[#6DB46F]/30" />
        <div className="absolute left-10 top-10 h-10 w-10 bg-[#DFE9DB]/85" />
        <div className="absolute left-0 top-20 h-10 w-10 bg-[#E8EFE5]" />
      </div>

      {/* Top-right corner accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 z-10 hidden lg:block"
      >
        <div className="absolute right-0 top-0 h-10 w-10 bg-[#4E9A47]/35" />
        <div className="absolute right-10 top-0 h-10 w-10 bg-[#DFE9DB]/85" />
        <div className="absolute right-0 top-10 h-10 w-10 bg-[#B6D7B2]/50" />
        <div className="absolute right-0 top-20 h-10 w-10 bg-[#E8EFE5]/80" />
      </div>

      {/* Bottom-left rich staircase leading into Dark Navy Section 06 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-10 hidden lg:block"
      >
        <div className="absolute bottom-0 left-0 h-20 w-20 bg-[#18412A]/88" />
        <div className="absolute bottom-0 left-20 h-10 w-20 bg-[#2F6E38]/82" />
        <div className="absolute bottom-0 left-40 h-10 w-20 bg-[#4E9A47]/68" />
        <div className="absolute bottom-0 left-[240px] h-10 w-10 bg-[#6DB46F]/45" />
        <div className="absolute bottom-10 left-20 h-10 w-10 bg-[#4E9A47]/55" />
        <div className="absolute bottom-20 left-0 h-10 w-10 bg-[#4E9A47]/65" />
        <div className="absolute bottom-20 left-10 h-10 w-10 bg-[#B6D7B2]/50" />
        <div className="absolute bottom-[120px] left-0 h-10 w-10 bg-[#6DB46F]/38" />
        <div className="absolute bottom-40 left-0 h-10 w-10 bg-[#DFE9DB]/80" />
      </div>
    </>
  );
}

export function DarkSectionLeftPixelBlocks() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-10 hidden lg:block"
    >
      <div className="absolute left-0 top-0 h-10 w-10 bg-[#2F6E38]/55" />
      <div className="absolute left-10 top-0 h-10 w-10 bg-[#4E9A47]/30" />
      <div className="absolute left-20 top-0 h-10 w-10 bg-[#163052]" />
      <div className="absolute left-0 top-10 h-10 w-10 bg-[#18412A]/65" />
      <div className="absolute left-0 top-20 h-10 w-10 bg-[#163052]/80" />
    </div>
  );
}

export function DarkSectionPixelBlocks() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 hidden lg:block"
    >
      {/* Top-right mosaic */}
      <div className="absolute right-0 top-0 h-20 w-20 bg-[#4E9A47]/68" />
      <div className="absolute right-20 top-0 h-10 w-20 bg-[#6DB46F]/45" />
      <div className="absolute right-40 top-0 h-10 w-10 bg-[#4E9A47]/28" />
      <div className="absolute right-20 top-10 h-10 w-10 bg-[#2F6E38]/48" />
      <div className="absolute right-0 top-20 h-20 w-10 bg-[#4E9A47]/48" />
      <div className="absolute right-10 top-20 h-10 w-10 bg-[#6DB46F]/30" />
      <div className="absolute right-0 top-40 h-10 w-10 bg-[#2F6E38]/38" />

      {/* Bottom-right mosaic */}
      <div className="absolute bottom-0 right-0 h-20 w-20 bg-[#2F6E38]/75" />
      <div className="absolute bottom-0 right-20 h-10 w-20 bg-[#4E9A47]/55" />
      <div className="absolute bottom-0 right-40 h-10 w-10 bg-[#6DB46F]/32" />
      <div className="absolute bottom-10 right-20 h-10 w-10 bg-[#6DB46F]/38" />
      <div className="absolute bottom-20 right-0 h-10 w-10 bg-[#4E9A47]/50" />
      <div className="absolute bottom-20 right-10 h-10 w-10 bg-[#B6D7B2]/25" />
    </div>
  );
}

export function FooterPixelBlocks() {
  return (
    <>
      {/* Right edge stepped cluster outside xl:px-20 2xl:px-28 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-0 hidden xl:block"
      >
        <div className="absolute right-0 top-0 h-10 w-10 bg-[#2F6E38]/45" />
        <div className="absolute bottom-0 right-0 h-10 w-10 bg-[#4E9A47]/35" />
        <div className="absolute right-10 top-0 h-10 w-10 bg-[#6DB46F]/25" />
        <div className="absolute bottom-0 right-10 h-10 w-10 bg-[#DFE9DB]/70" />
      </div>

      {/* Bottom-left sage anchor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-0 hidden xl:block"
      >
        <div className="absolute bottom-0 left-0 h-10 w-10 bg-[#DFE9DB]/75" />
        <div className="absolute bottom-10 left-0 h-10 w-10 bg-[#E8EFE5]/80" />
      </div>
    </>
  );
}

export function PageCornerPixelBlocks() {
  return (
    <>
      {/* Top-right compact 80x80 architectural corner cluster (xl+ only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 z-0 hidden h-[80px] w-[80px] xl:block"
      >
        <div className="absolute right-0 top-0 h-10 w-10 bg-[#2F6E38]/55" />
        <div className="absolute right-10 top-0 h-10 w-10 bg-[#4E9A47]/42" />
        <div className="absolute right-0 top-10 h-10 w-10 bg-[#B6D7B2]/45" />
      </div>

      {/* Bottom-left 3-tile sage anchor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-0 hidden lg:block"
      >
        <div className="absolute bottom-0 left-0 h-10 w-10 bg-[#DFE9DB]/85" />
        <div className="absolute bottom-0 left-10 h-10 w-10 bg-[#E8EFE5]" />
        <div className="absolute bottom-10 left-0 h-10 w-10 bg-[#CEDECA]/65" />
      </div>
    </>
  );
}
