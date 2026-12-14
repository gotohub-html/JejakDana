"use client";

import { useEffect } from "react";

export function useHomeMotion() {
  useEffect(() => {
    const preference = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    );
    let scrollTo: ((target: HTMLElement) => void) | undefined;
    let cleanup: (() => void) | undefined;
    let disposed = false;

    function navigateToSection(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }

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

      const gsapModule = await import("gsap").catch(() => null);
      if (!gsapModule || disposed || !preference.matches || cleanup) return;
      const { gsap } = gsapModule;

      gsap.ticker.lagSmoothing(0);

      const animations = gsap.context(() => {}, page);

      const animated = new WeakSet<Element>();
      let observer: IntersectionObserver;

      function triggerMotion(target: Element) {
        if (animated.has(target)) return;
        animated.add(target);
        observer.unobserve(target);
        animations.add(() => {
          const fills = target.querySelectorAll("[data-fill]");
          if (fills.length) {
            gsap.from(fills, {
              scaleX: 0,
              transformOrigin: "left",
              duration: 0.5,
              ease: "power3.out",
              clearProps: "transform,transformOrigin",
            });
          }
          const gaps = target.querySelectorAll("[data-gap]");
          if (gaps.length) {
            gsap.from(gaps, { opacity: 0, duration: 0.2, delay: 0.5, clearProps: "opacity" });
          }
        });
      }

      function revealSectionAndAbove(target: HTMLElement) {
        if (!page) return;
        const targetRect = target.getBoundingClientRect();
        const targetBottom = targetRect.bottom + window.scrollY;
        const targetViewportBottom =
          targetRect.top + window.scrollY + window.innerHeight;
        const cutoff = Math.max(targetBottom, targetViewportBottom);

        page
          .querySelectorAll('[data-motion="compare"]')
          .forEach((el) => {
            if (animated.has(el)) return;
            const elTop = el.getBoundingClientRect().top + window.scrollY;
            if (target.contains(el) || el === target || elTop <= cutoff) {
              triggerMotion(el);
            }
          });
      }

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const { target, isIntersecting, boundingClientRect } = entry;
            if (!isIntersecting) {
              // Elemen yang sudah terlewati di atas viewport tetap langsung terlihat.
              if (boundingClientRect.top < 0) {
                observer.unobserve(target);
              }
              continue;
            }
            triggerMotion(target);
          }
        },
        { threshold: 0.01, rootMargin: "80px 0px 120px 0px" },
      );

      scrollTo = (target) => {
        revealSectionAndAbove(target);
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.setTimeout(() => revealSectionAndAbove(target), 260);
      };

      page
        .querySelectorAll('[data-motion="compare"]')
        .forEach((el) => observer.observe(el));

      cleanup = () => {
        scrollTo = undefined;
        observer.disconnect();
        animations.revert();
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
