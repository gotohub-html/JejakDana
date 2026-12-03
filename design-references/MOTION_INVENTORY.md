# JejakDana — Motion Study & Implementation Inventory

Compiled via `awwwards-motion-study` from live instrumentation on **Weiss & Lameraner Media Group** (`https://www.weisslameraner.com/en` — Next.js + Tailwind + Lenis) and **Kopetzki** (`https://kopetzki.law/` — Next.js + Tailwind + Lenis), constrained by `unslop` §9 (Motion) and `prefers-reduced-motion`.

## 1. Observed Motion DNA (Instrument Evidence)

| Source | Stack | Scroll Model | Observed Easing | Duration Quartiles | Key Mechanisms Observed |
| --- | --- | --- | --- | --- | --- |
| `weisslameraner.com/en` | Next.js + Tailwind | Lenis | `cubic-bezier(0.16, 1, 0.3, 1)` (7 uses) | p25 `800ms`, median `900ms`, p75 `1200ms` | CSS `clipPath` media curtain (`1200ms`), `opacity 0→1` text reveal (`800ms`), 0 heavy ScrollTrigger pins |
| `kopetzki.law` | Next.js + Tailwind | Lenis + Swiper | Quiet institutional ease | Crisp hover transitions | `180` hover rules across nav links, hairline rows, and directional buttons |

*Capture artifacts stored locally:*
- Recording: `C:\Users\Admin\.awwwards-mcp\images\motion-64c5c579c1-desktop.webm`
- Motion sheet: `design-references/weisslameraner-motion-sheet.md`

---

## 2. JejakDana Motion Inventory (Ready for Next.js Implementation)

Every animation below traces directly to the studied `cubic-bezier(0.16, 1, 0.3, 1)` / `cubic-bezier(0.22, 1, 0.36, 1)` architectural motion grammar and respects `unslop` §9 (zero looping pulses, zero bouncy springs, zero `transition-all`, zero layout-property animation).

| Element / Surface | Page | Trigger | Properties Animated | Duration | Easing | Stagger / Overlap | Reduced-Motion Fallback |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hero headline & subcopy | Beranda (`1:991`) | Initial load (once) | `opacity 0→1`, `translateY(10px→0)` | `450ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | `50ms` between H1, subhead, CTAs | Instant `opacity: 1`, `translateY(0)` |
| Hero featured project photo | Beranda (`1:991`) | Initial load (once) | `clip-path: inset(8% 0 0 0 → 0%)`, `opacity 0.9→1` | `750ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Starts at `+80ms` | Full frame visible immediately |
| Editorial section entrances (KPI row, Proyek Pilihan, Peta, CTA) | Beranda (`1:991`) | Scroll enter (`IntersectionObserver`, threshold `0.15`, **once**) | `opacity 0→1`, `translateY(12px→0)` | `500ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | `45ms` stagger (max 4 items) | No transform; visible without JS |
| Project card photos | Beranda, Profil Desa | Scroll enter (once) | `clip-path: inset(6% 0 0 0 → 0%)` | `650ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Paired with card fade | Static full image |
| Dual-track progress bars (Dana Cair vs Fisik) | All project cards & Detail Proyek | Scroll enter / data change | `transform: scaleX(0→value)` (`transform-origin: left`) | `600ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Track 2 starts `+90ms` after Track 1 | Final `scaleX(value)` immediately |
| Treemap bidang filter (`F02`) | Profil Desa / Analitik | Click / hover | `opacity` (dim unselected to `0.45`), `border-color` | `160ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Immediate | Instant state change |
| Sidebar nav items & hairline buttons | App Shell (8 pages) | Hover / active press | `background-color`, `color`, `border-color`, press `scale(0.98)` | `140ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | None | Color change only, no scale |
| Directional arrows (`→`, `↗`) on CTAs | Beranda, Profil, Draf LAPOR! | Hover | `transform: translateX(3px)` | `160ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | None | Static arrow |
| Geofence result banner (`12 m` valid / `84 m` outside) | Kelola Desa (`F12`), Verifikasi Warga (`F10`) | Server response | `opacity 0→1`, `translateY(6px→0)` | `260ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | None | Instant mount |
| Red badge + "Buat draf laporan" reveal | Detail Proyek (`F08`/`F17`) | 3rd valid mismatch saved | `opacity 0→1`, `translateY(6px→0)` | `300ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | None | Instant state swap |

---

## 3. Technical Rebuild Guardrails (Next.js App Router)

1. **Smooth Scroll:** Optional **Lenis** on public `Beranda` only (never hijack native scroll inside dense App Shell tables, forms, or mobile camera views).
2. **Zero JS Blank-Section Risk:** Default SSR markup renders visible; scroll reveals apply via progressive-enhancement class or lightweight `IntersectionObserver` (`once: true`) so crawlers and slow Android phones never see stuck `opacity: 0` blocks.
3. **Strict GPU-Only Properties:** Transition only `transform`, `opacity`, `clip-path`, `color`, `background-color`, `border-color`. Never animate `width`, `height`, `top`, `left`, `margin`, or `filter: blur()`.
4. **Accessible Reduced Motion:** Wrap all reveals and smooth scroll behind `@media (prefers-reduced-motion: reduce)` disabling transforms and Lenis.
