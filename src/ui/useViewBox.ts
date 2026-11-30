import { useCallback, useEffect, useRef, useState } from 'react';

export interface VB { x: number; y: number; w: number; h: number }

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** SVG viewBox күйі және оның тегіс анимациясы (250–400 мс, ease-in-out). */
export function useViewBox(initial: VB) {
  const [vb, setVbState] = useState<VB>(initial);
  const ref = useRef(initial);
  const raf = useRef<number>(0);
  const setVb = useCallback((v: VB) => { cancelAnimationFrame(raf.current); ref.current = v; setVbState(v); }, []);
  const timer = useRef<number>(0);
  const animateTo = useCallback((to: VB, done?: () => void, ms = 340) => {
    cancelAnimationFrame(raf.current);
    clearTimeout(timer.current);
    if (prefersReducedMotion() || ms <= 0) { ref.current = to; setVbState(to); done?.(); return; }
    const from = ref.current;
    const t0 = performance.now();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf.current); clearTimeout(timer.current);
      ref.current = to; setVbState(to); done?.();
    };
    const step = (t: number) => {
      if (finished) return;
      const k = Math.min(1, (t - t0) / ms);
      if (k >= 1) { finish(); return; }
      const e = ease(k);
      const v = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e };
      ref.current = v; setVbState(v);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    // Фондық қойындыда rAF тоқтап қалуы мүмкін — өту бәрібір аяқталады
    timer.current = window.setTimeout(finish, ms + 150);
  }, []);
  useEffect(() => () => { cancelAnimationFrame(raf.current); clearTimeout(timer.current); }, []);
  return { vb, setVb, animateTo, current: ref };
}

/** Экрандағы нүктені SVG координатасына аудару. */
export function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const pt = svg.createSVGPoint();
  pt.x = clientX; pt.y = clientY;
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const r = pt.matrixTransform(m.inverse());
  return { x: r.x, y: r.y };
}

export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, size };
}
