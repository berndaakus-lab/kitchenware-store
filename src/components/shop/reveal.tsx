"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Scroll reveal. One shared observer for the whole page; each element is observed once and
 * released after it appears.
 *
 * Elements already on screen at load are left alone, so the first screen never waits on
 * JavaScript. Elements below the fold are hidden (opacity and a 16px offset only, so no layout
 * shift) and revealed as they near the viewport. `index` staggers siblings by 60ms, in groups of
 * four, so a row lands in under 200ms.
 */
let observer: IntersectionObserver | undefined;

function getObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-revealed", "");
        observer?.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  return observer;
}

export function Reveal({ children, index = 0, className }: { children: ReactNode; index?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already visible: do nothing
    el.setAttribute("data-armed", "");
    const io = getObserver();
    io.observe(el);
    return () => io.unobserve(el);
  }, []);

  return (
    <div
      ref={ref}
      data-reveal=""
      className={className}
      style={{ "--reveal-delay": `${(index % 4) * 60}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  );
}
