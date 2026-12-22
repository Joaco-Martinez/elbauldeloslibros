'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/** Cada cuánto pasan solas (ms). */
const CADA = 6000;

/**
 * Una sola fila de tarjetas que se desliza (dedo en celular, flechas en compu) y avanza sola.
 * Se frena con el mouse encima y para del todo en cuanto la persona la toca o usa las flechas.
 * No avanza sola si no está a la vista, si entran todas o si el sistema pide menos movimiento.
 */
export function ReviewsCarousel({ children, resumen }: { children: ReactNode; resumen?: ReactNode }) {
  const lista = useRef<HTMLUListElement>(null);
  const encima = useRef(false);
  const [desborda, setDesborda] = useState(false);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    const el = lista.current;
    if (!el) return;
    const medir = () => setDesborda(el.scrollWidth > el.clientWidth + 4);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setAuto(false);
    return () => ro.disconnect();
  }, []);

  const mover = useCallback((dir: 1 | -1, paso: 'tarjeta' | 'pagina') => {
    const el = lista.current;
    const primera = el?.firstElementChild as HTMLElement | null;
    if (!el || !primera) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const ancho = primera.offsetWidth + gap;
    const porVista = paso === 'tarjeta' ? 1 : Math.max(1, Math.floor((el.clientWidth + gap) / ancho));
    const max = el.scrollWidth - el.clientWidth;
    let left = el.scrollLeft + dir * porVista * ancho;
    if (dir === 1 && el.scrollLeft >= max - 4) left = 0;
    if (dir === -1 && el.scrollLeft <= 4) left = max;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left, behavior: quieto ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => {
    const el = lista.current;
    if (!el || !auto || !desborda) return;
    let visible = false;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    const t = setInterval(() => {
      if (visible && !encima.current && !document.hidden) mover(1, 'tarjeta');
    }, CADA);
    return () => {
      clearInterval(t);
      io.disconnect();
    };
  }, [auto, desborda, mover]);

  const parar = () => setAuto(false);
  const flecha =
    'focus-ring grid h-11 w-11 place-items-center rounded-full bg-forest text-[18px] font-bold text-cream transition-transform duration-200 hover:scale-105';

  return (
    <div
      onMouseEnter={() => (encima.current = true)}
      onMouseLeave={() => (encima.current = false)}
      onPointerDown={parar}
      onWheel={(e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && parar()}
      onKeyDown={parar}
      onFocus={parar}
    >
      {(resumen || desborda) && (
        <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-4">
          <div>{resumen}</div>
          {desborda && (
            <div className="hidden gap-2 md:flex">
              <button type="button" className={flecha} aria-label="Reseñas anteriores" onClick={() => mover(-1, 'pagina')}>
                <span aria-hidden="true">←</span>
              </button>
              <button type="button" className={flecha} aria-label="Reseñas siguientes" onClick={() => mover(1, 'pagina')}>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>
      )}
      <ul
        ref={lista}
        role="list"
        aria-label="Reseñas de compradores"
        tabIndex={desborda ? 0 : undefined}
        className="focus-ring relative -mx-[var(--gutter)] mt-5 flex snap-x snap-mandatory scroll-px-[var(--gutter)] gap-3 overflow-x-auto overscroll-x-contain px-[var(--gutter)] pb-2 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:gap-4 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
    </div>
  );
}
