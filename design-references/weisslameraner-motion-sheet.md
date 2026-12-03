# Motion sheet — https://www.weisslameraner.com/en

- duration: 22.6s
- phases: 28 (4 kind-runs → 4 keyframes)
- page height: 8878px
- viewport: 1440×900 — trail/overlay math scaled to the 720px tile grid
- trail: 5 points, bbox (476.2734375,302.9375)–(720,760.875)

## kf 0 — t=0.6s · phase=dwell · scrollY=0px · expected: entrance / idle

![kf 0](sheet-kf-0.jpg)

changed: mask 0: visual delta between kf 0 and kf 1 — blank mask ≈ static span → sheet-diff-0.jpg

## kf 1 — t=7.3s · phase=scroll · scrollY=450px · expected: scroll-triggered section

![kf 1](sheet-kf-1.jpg)

changed: mask 1: visual delta between kf 1 and kf 2 — blank mask ≈ static span → sheet-diff-1.jpg

## kf 2 — t=15.0s · phase=hover · scrollY=9000px · expected: hover transition on target @(720,2223)

![kf 2](sheet-kf-2.jpg)

changed: mask 2: visual delta between kf 2 and kf 3 — blank mask ≈ static span → sheet-diff-2.jpg

## kf 3 — t=21.1s · phase=return · scrollY=0px · expected: scroll-back to top

![kf 3](sheet-kf-3.jpg)
