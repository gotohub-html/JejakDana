---
version: "2.0"
name: JejakDana Direction B Design System
description: Civic transparency utility built on white canvas, sage highlights, cool mist surfaces, deep navy ink, field green accents, and interactive village mapping.
dials:
  energy: 3
  rhythm: 3
  motion: 2
colors:
  canvas: "#FFFFFF"
  surface: "#F4F7F5"
  sage: "#EBF3EA"
  sageBorder: "#D1E2CF"
  navy: "#0B1F3B"
  navySoft: "#173052"
  fieldGreen: "#4E9A47"
  fieldGreenBright: "#53A647"
  fieldGreenDark: "#256B28"
  muted: "#556270"
  subtle: "#707D8B"
  line: "#E2E8E4"
typography:
  sans: "Plus Jakarta Sans Variable"
  displayKpi: "Bricolage Grotesque Variable"
  minUiSize: "12px"
radii:
  control: "12px"
  card: "24px"
  modal: "28px"
  pill: "9999px"
---

## Overview

JejakDana uses **Direction B**, a bright civic transparency design system calibrated at **ENERGY 3 / RHYTHM 3 / MOTION 2**.

Why Direction B replaced the earlier `weisslameraner.com` archival direction:

- `weisslameraner.com` relies on sharp `0px` editorial media framing, sparse dark stone blocks, and long literary pacing suited to a media agency rather than daily citizen budget verification.
- JejakDana serves residents, village officials, and auditors comparing APBDes allocations against physical progress in Desa Contoh Makmur. It pairs a high-legibility `#FFFFFF` canvas, `#EBF3EA` sage zones, and `#F4F7F5` cool mist surfaces anchored by deep Navy (`#0B1F3B`) and Field Green (`#256B28` / `#4E9A47`).
- Rounded interactive affordances make filters, search chips, and modals approachable on both mobile and desktop viewports, while a real interactive OpenStreetMap + Esri World Imagery satellite map (`maplibre-gl`) anchors every village project to verifiable GPS coordinates.

## Visual Dials

- **ENERGY 3:** Balanced visual contrast with crisp white cards, sage accent bands, and high-contrast Navy typography without neon glare.
- **RHYTHM 3:** Structured civic density for APBDes metrics, project registries, dual-track comparison bars, and field photo evidence grids.
- **MOTION 2:** Data-first restraint where motion clarifies numbers and spatial feedback without theatrical page choreography.

## Colors and Semantic Tokens

Tokens defined in `src/app/globals.css`:

- **Canvas (`--color-canvas: #FFFFFF`):** Primary page background and opaque card surface.
- **Surface (`--color-surface: #F4F7F5`):** Cool mist secondary container background for summary panels, charts, and subtle surface stepping.
- **Sage (`--color-sage: #EBF3EA`, `--color-sage-border: #D1E2CF`):** Light civic highlight bands, guidance callouts, and active verification containers.
- **Navy (`--color-navy: #0B1F3B`, `--color-navy-soft: #173052`):** Primary ink for headings, body copy, dark action controls, and contrast pills.
- **Field Green (`--color-field-green: #4E9A47`, `--color-field-green-bright: #53A647`, `--color-field-green-dark: #256B28`):** Primary civic action accent, focus ring (`2px solid #4e9a47`), and positive progress indicators.
- **Neutral Text and Borders (`--color-muted: #556270`, `--color-subtle: #707D8B`, `--color-line: #E2E8E4`):** Secondary metadata, form labels, and `1px solid` card/divider borders.
- **Status Tokens (strictly semantic for project verification and anomaly badges):**
  - Red (`--color-status-red: #B82323`, `--color-status-red-bg: #FDE8E8`): `perlu_tindak_lanjut` / mismatch quorum or critical alerts.
  - Amber (`--color-status-amber: #92540C`, `--color-status-amber-bg: #FDF3D7`): `perlu_perhatian` / gap or price warnings.
  - Green (`--color-status-green: #256B28`, `--color-status-green-bg: #DCEFD8`): `terverifikasi_lokasi` / verified field state.
  - Slate (`--color-status-slate: #475569`, `--color-status-slate-bg: #EAECEB`): `belum_terverifikasi` / neutral unverified or archived states.

## Typography

JejakDana uses a strict **2-font system** with zero `font-mono` and zero italic accent spans:

1. **Primary UI and Body (`--font-sans`):** `"Plus Jakarta Sans Variable"` upright for all navigation, headings, form labels, descriptions, project codes, and metadata.
2. **Display KPI Numerals (`--font-display` via `.font-kpi`):** `"Bricolage Grotesque Variable"` with `font-variant-numeric: tabular-nums` for APBDes totals, budget percentages, disbursement gaps, and summary KPI counters.
3. **Minimum Text Size:** All readable UI text, badges, captions, and form hints stay at `12px` (`text-xs`) or larger; never shrink labels below `12px`.

## Shape Hierarchy (`radius-hierarchy`)

Three distinct radius tiers communicate control affordance at a glance:

- **`rounded-xl` (`12px`):** Text inputs, `select` controls, `PillSelect` triggers, filter/search chips, and secondary inline buttons.
- **`rounded-[24px]` / `rounded-[28px]`:** Project cards, APBDes panels, form sections, and `<dialog>` modals (`24px` standard cards, `28px` featured or modal surfaces).
- **`rounded-full`:** Reserved strictly for primary CTAs, status badges, and circular dock/map controls (such as zoom, basemap toggle, or floating action buttons).

## Liquid-Glass Dosage Rule

Frosted translucency (`backdrop-filter: blur(...)`) is restricted strictly to **floating surfaces layered over dynamic photo or map content**:

- Sticky top navigation bar (`.jejak-glass-bar`)
- Mobile floating bottom dock (`.jejak-glass-dock`)
- Map basemap/zoom controls and floating map popovers/lightboxes (`.jejak-glass-panel`, `.jejak-glass-dark`)

Standard cards resting on the `#FFFFFF` canvas or `#F4F7F5` surface must stay crisp opaque solid `#FFFFFF` with `1px solid #E2E8E4` (`border-line`). Never apply frosted blur to static content cards.

## Data-First Motion Policy

Motion is scoped exclusively to **data comprehension primitives**:

- **Animate:** `Meteran` dual-track disbursement vs. physical progress comparison bars and the APBDes vertical bar chart.
- **Do not animate:** Avoid repeated entrance fade-ins or stagger reveals on `<h1>`, section headings, or project card grids. Content renders immediately on navigation.
- **Popover / Reduced Motion:** Lightweight popovers (`jejakPopoverIn`, `170ms`) and all chart/bar animations must respect `prefers-reduced-motion: reduce` with instant final state parity.

## Do's and Don'ts Checklist

- **Do:** Include explicit `illustration` / descriptive `alt` context and clear visual tags on every `/images/` asset (differentiating archival/illustrative sample photos from real field evidence).
- **Do:** Provide visible `<label>` elements on every form input, filter, and `PillSelect` control.
- **Do:** Use native `<dialog>` elements for modals and lightboxes with proper Escape handling, backdrop dismissal, and focus restoration.
- **Do:** Keep all interactive controls at `>= 44px` touch target height on mobile breakpoints and maintain visible `:focus-visible` outlines (`2px solid #4e9a47`).
- **Don't:** Add decorative `ArrowUpRight` arrows or faux-link icons onto internal filters, cards, or non-external controls.
- **Don't:** Introduce `font-mono`, italic spans inside display headlines, or em dashes in UI copy or documentation.
- **Don't:** Blur static content cards on white canvas or use non-semantic neon colors outside the status token set.
