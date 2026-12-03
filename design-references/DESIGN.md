---
version: alpha
name: Weiss & Lameraner Media Group (Reference for JejakDana)
description: Editorial media house landing page built on Next.js, Tailwind CSS, and Lenis, captured as a verified reference for JejakDana's light-paper editorial cadence and hairline grid craft.
colors:
  ink: "#000000"
  paper: "#ffffff"
  stone900: "#1c1917"
  stone600: "#57534e"
  stone500: "#78716c"
typography:
  primary: "figtreeUpright, \"figtreeUpright Fallback\""
  bodySize: "16px"
  displaySizes: ["48px", "56px", "60px", "72px"]
rounded:
  sharp: "0px"
  pill: "999px"
spacing:
  base: "8px"
  sectionPaddingY: "144px"
  containerMaxWidth: "1280px"
components:
  servicesSection: "#services.bg-white"
  aboutSplit: "#about.relative"
---

## Overview

`weisslameraner.com/en` is an editorial Next.js + Tailwind CSS site using warm stone neutrals, sharp `0px` editorial media framing, `1px` solid horizontal and vertical hairline dividers, and deliberate light/dark section contrast [S1][S2][S3]. Alongside secondary Awwwards index references (`kopetzki.law` for institutional authority on Next.js + Tailwind + Lenis, `grids03.obys.agency` for archival ledger grid rhythm, and `humanastudio.com` for calm typography), this capture grounds JejakDana's frontend tokens and section pacing before coding begins [S1][S2][S3].

## Colors

Observed color palette from computed styles across 800 scanned DOM nodes [S1]:

- **Primary Ink (`#000000`)** — observed (`count: 445`), used for display headings and high-contrast editorial typography.
- **Paper Surface (`#ffffff`)** — observed (`count: 109`), primary light page background across hero and services bands [S2][S4].
- **Deep Stone Surface (`#1c1917`)** — observed (`count: 7`), used for dark contrast bands (`#about.relative`, `#contact.relative`) that anchor editorial storytelling and KPI rows [S2][S5].
- **Muted Stone Inks (`#57534e`, `#78716c`)** — observed (`count: 1` each in truncated sample), used for secondary descriptions and hairline labels.
- **Dark-Band Translucent Text (`rgba(255, 255, 255, 0.72)`, `0.60`, `0.42`)** — observed (`count: 7` combined), creates calm text hierarchy on dark stone sections without introducing extra hues.

**Proposed mapping for JejakDana (marked proposed, not observed on reference):** warm archival paper `#F8F7F4` (`Beranda` / `Masuk`), quiet graphite `#FAFAFA` (App Shell), `#FFFFFF` cards, archival ink `#141923` for dark contrast bands, primary ink `#171717`, and disciplined civic cobalt `#1642B0` + semantic green/amber/red strictly for Dana Desa status and dual-track progress bars.

## Typography

Observed typography aggregate [S1]:

- **Primary Family:** `figtreeUpright, "figtreeUpright Fallback"` — observed (`count: 798`, weights `300–800`).
- **Dominant Body Size:** `16px` (`count: 632`, `line-height: 24px`, `letter-spacing: normal`) — confirmed on `#services.bg-white` and `#about.relative` roots [S4][S5].
- **Secondary / Meta Sizes:** `12px` (`count: 64`), `14px` (`count: 22`), `20px` (`count: 26`).
- **Display Scale:** `36px` (`count: 9`), `48px` (`count: 11`), `56px` (`count: 3`), `60px` (`count: 8`), `72px` (`count: 7`) with tight negative tracking (`-0.9px` to `-1.8px`).

**Proposed mapping for JejakDana:** keep our unified Figma 2-font system (`Plus Jakarta Sans` at weights `400`/`500`/`600` + `JetBrains Mono` for project codes, rupiah figures, coordinates, and timestamps), adopting the same tight display tracking (`-1.6px` at `54px` Hero, `-0.75px` at `30px` Page H1) and generous `1.5` body line height.

## Layout

Observed document structure (`totalHeight: 8878px`, `scrollMode: document`, `maxWidth: 1280px`) [S2][S4]:

- **Band Rhythm (8 bands):** alternates clean white bands (`rgb(255, 255, 255)`) with full-bleed dark stone bands (`#about.relative` at `y=2912px`, `h=576px`; `#contact.relative` at `y=7624px`, `h=1254px`) [S2][S3].
- **Container Anatomy:** `.container.mx-auto.px-6` caps content at `1280px` width (`padding: 0 24px`) inside `1440px` desktop viewport [S4].
- **Spacing Scale:** observed 8px-dominant scale (`8, 12, 16, 20, 24, 32, 48, 64, 80, 96px`) with generous `144px` vertical section padding (`py-24 lg:py-36`) on editorial sections [S1][S4].
- **Grid Patterns:** `grid lg:grid-cols-2` (`720px / 720px` full-bleed split) on `#about.relative` [S5], and 3-column hairline-divided feature & stat rows observed in full-page screenshot [S3].

## Elevation & Depth

- **Shadows:** effectively absent — observed `rgba(0, 0, 0, 0)` across scanned nodes (`count: 1`) [S1]. Depth is established strictly through **light/dark surface stepping** (`#ffffff` vs `#1c1917`) and **`1px solid` hairlines** (`count: 7`) [S1][S3].
- **Overlays:** cookie consent modal was present during live capture [S3] and excluded from design tokens.

## Shapes

- **Editorial Corners:** `0px` sharp corners observed on `#services.bg-white` and `#about.relative` roots and photography panels [S4][S5].
- **Interactive Controls:** crisp rectangular hairline buttons (`1px solid`, trailing arrow `→`) and circular directional button (`borderRadius: 999px`, `count: 1`) observed in screenshot and token scan [S1][S3].
- **Proposed adaptation for JejakDana:** keep soft `8–12px` card/control radii from JejakDana's Figma App Shell (friendly civic utility) while adopting hairline borders (`rgba(23,23,23,0.08)`) and eliminating decorative shadows and pill clutter.

## Components

### 1. Services & Editorial Guide Section (`#services.bg-white`)
- **Observed selector / root:** `section#services.bg-white` (`y=3488px`, `1440 × 826px`, inner container `1280 × 538px`, `padding: 144px 0`, `background: #ffffff`) [S4].
- **Typography tuple:** `figtreeUpright`, `16px`, weight `400`, `line-height: 24px`, `letter-spacing: normal` on root [S4].
- **Visual anatomy:** 3-column editorial breakdown separated cleanly by a horizontal `1px` hairline rule above a split action prompt with a circular dark arrow button [S3].

### 2. Full-Bleed Dark Split Section (`#about.relative`)
- **Observed selector / root:** `section#about.relative` (`y=2909px`, `1440 × 579px`, `bg-stone-950`, `text-white`, `overflow: hidden`) [S5].
- **Layout:** `grid lg:grid-cols-2` (`720px | 720px`) pairing concise editorial copy + hairline CTA button on dark stone with edge-to-edge editorial photography on the right [S3][S5].
- **Relevance to JejakDana:** directly informs JejakDana's `Masuk Warga` split trust card and `Beranda` dark archival CTA band.

## Do's and Don'ts

- **Do (observed):** Alternate light surfaces with restrained dark ink bands to anchor high-trust stats and CTAs without neon colors [S2][S3].
- **Do (observed):** Use `1px solid` hairline dividers and generous vertical rhythm (`64–144px` on landing bands) instead of stacking heavy drop shadows [S1][S4].
- **Do (proposed for JejakDana):** Pair `Plus Jakarta Sans` (`400/500/600`) with `JetBrains Mono` for all financial figures, coordinates, and project codes (`JD-3201-014`, `JD-3201-027`).
- **Don't (observed / unslop):** Never apply heavy `transition: all` (observed on raw Tailwind utility resets in [S4]/[S5]); specify explicit GPU-only properties (`transform`, `opacity`, `clip-path`, `color`, `background-color`, `border-color`).
- **Don't (proposed for JejakDana):** Never copy the cookie banner or lifestyle imagery; keep JejakDana strictly grounded in village infrastructure photography and neutral civic reporting.

## Sources

- [S1] `export_design_tokens` — `https://www.weisslameraner.com/en` — `1795949193880` — `tokens.json`
- [S2] `analyze_page_structure` — `https://www.weisslameraner.com/en` — `1795949201809` — `structure.json`
- [S3] `capture_live_site` — `weisslameraner-desktop.png` (copied from `C:\Users\Admin\.awwwards-mcp\images\capture-64c5c579c161-desktop.png`)
- [S4] `capture_component` — `#services.bg-white` — `component-services.json`
- [S5] `capture_component` — `#about.relative` — `component-about.json`

## Coverage and limitations

- Desktop viewport (`1440×900`) only; mobile viewport was not captured in this pass.
- `export_design_tokens` reached the `maxNodes: 800` cap (`nodesTruncated: true`), so secondary colors below fold may be under-counted [S1].
- A cookie consent modal overlaid the hero media during `capture_live_site` and `record_site_motion` [S3].
- Hover states on `weisslameraner.com/en` returned `0` static CSS `:hover` rules (`analyze_hover_census`), whereas secondary reference `kopetzki.law` exposed `180` hover rules.

## Unresolved details

- Original CSS custom property names from `weisslameraner.com/en` source repository are not recoverable from compiled Tailwind output.
- Dark-mode / `prefers-color-scheme: dark` tokens were not observed.
- Focus-visible ring styling was not directly observed and must be authored explicitly (`2px solid #1642B0`, `offset 2px`) in JejakDana's codebase for keyboard accessibility.
