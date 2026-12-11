import { useEffect } from 'react';

/**
 * Lightweight event-delegated pointer specular highlight for `.surface-card` elements.
 * Automatically disabled on coarse touch pointers and when prefers-reduced-motion is set.
 */
export function useSpatialCards() {
  useEffect(() => {
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      window.matchMedia('(pointer: coarse)').matches
    ) {
      return;
    }

    let rafId = 0;
    let lastEvent: PointerEvent | null = null;

    const applyHighlight = () => {
      rafId = 0;
      const event = lastEvent;
      if (!event) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('.surface-card') : null;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${Math.round(event.clientX - rect.left)}px`);
      target.style.setProperty('--my', `${Math.round(event.clientY - rect.top)}px`);
    };

    const onPointerMove = (event: PointerEvent) => {
      lastEvent = event;
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyHighlight);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);
}
