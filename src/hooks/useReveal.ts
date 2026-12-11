import { useEffect } from 'react';

/**
 * Progressive scroll-reveal observer for `[data-reveal]` sections.
 * Content remains visible by default if reduced-motion is preferred or IO is unavailable.
 */
export function useScrollReveal() {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      for (const el of nodes) {
        el.dataset.revealed = 'true';
      }
      return;
    }

    document.documentElement.dataset.motion = 'ready';

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            target.dataset.revealed = 'true';
            observer.unobserve(target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' },
    );

    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        el.dataset.revealed = 'true';
      } else {
        observer.observe(el);
      }
    }

    return () => observer.disconnect();
  }, []);
}
