"use client";

import { useEffect } from "react";
import "lenis/dist/lenis.css";

export function useHomeMotion() {
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let scrollTo: ((target: HTMLElement) => void) | undefined;
    let cleanup: (() => void) | undefined;
    let disposed = false;

    function navigateToSection(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
          event.metaKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;

      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!link || link.target || link.hasAttribute("download")) return;

      const hash = link.hash;
      const target = document.getElementById(hash.slice(1));
      if (!target) return;

      event.preventDefault();
      // Use Next.js's patched history API so Back restores the home route.
      if (location.hash !== hash) history.pushState(null, "", hash);
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      if (scrollTo) scrollTo(target);
      else target.scrollIntoView({ block: "start" });
    }

    async function updateMotion() {
      cleanup?.();
      cleanup = undefined;
      const page = document.querySelector("main");
      if (!preference.matches || !page) return;

      const modules = await Promise.all([
        import("gsap"),
        import("lenis"),
      ]).catch(() => null);
      if (!modules || disposed || !preference.matches || cleanup) return;
      const [{ gsap }, { default: Lenis }] = modules;

      const lenis = new Lenis({
        lerp: 0.14,
        allowNestedScroll: true,
        stopInertiaOnNavigate: true,
      });
      scrollTo = (target) => lenis.scrollTo(target);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);

      const animations = gsap.context(() => {});
      const observer = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          animations.add(() => {
            const ease = "power3.out";
            switch (target.getAttribute("data-motion")) {
              case "tiles":
                gsap.from(target.children, {
                  scaleY: 0, transformOrigin: "top", duration: 0.46,
                  stagger: 0.045, ease, clearProps: "transform,transformOrigin",
                });
                break;
              case "compare":
                gsap.from(target.querySelectorAll("[data-fill]"), {
                  scaleX: 0, transformOrigin: "left", duration: 0.7,
                  stagger: 0.18, ease, clearProps: "transform,transformOrigin",
                });
                // Selisih baru muncul setelah kedua batang selesai, supaya mata membaca urutannya.
                gsap.from(target.querySelectorAll("[data-gap]"), {
                  opacity: 0, duration: 0.4, delay: 0.85, clearProps: "opacity",
                });
                break;
              case "steps":
                gsap.from(target.children, {
                  y: 16, opacity: 0, duration: 0.5, stagger: 0.12,
                  ease, clearProps: "transform,opacity",
                });
                break;
              case "photo":
                gsap.fromTo(target, { clipPath: "inset(0 0 0 8%)" }, {
                  clipPath: "inset(0 0 0 0%)", duration: 0.75, ease, clearProps: "clipPath",
                });
                break;
              default:
                gsap.from(target.matches("h1") ? target.children : target, {
                  y: 12, opacity: 0.55, duration: 0.5, stagger: 0.05,
                  ease, clearProps: "transform,opacity",
                });
            }
          });
        }
      }, { threshold: 0.12 });
      page.querySelectorAll("h1, h2, [data-motion]").forEach(el => observer.observe(el));

      cleanup = () => {
        scrollTo = undefined;
        observer.disconnect();
        animations.revert();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    }

    preference.addEventListener("change", updateMotion);
    window.addEventListener("click", navigateToSection);
    void updateMotion();
    return () => {
      disposed = true;
      preference.removeEventListener("change", updateMotion);
      window.removeEventListener("click", navigateToSection);
      cleanup?.();
    };
  }, []);
}
