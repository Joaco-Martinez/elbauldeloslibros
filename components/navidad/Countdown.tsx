'use client';

import { useEffect, useState } from 'react';

interface CountdownProps {
  /** Hasta cuándo (ms). */
  until: number;
  /** compact: "12d 05h 31m 08s" en una línea · boxes: cajitas grandes con días, horas, minutos y segundos. */
  variant?: 'compact' | 'boxes';
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/**
 * Cuenta regresiva. Arranca recién en el navegador (en el servidor muestra guiones),
 * así la hora del servidor y la del celular no se pelean.
 */
export function Countdown({ until, variant = 'compact', className = '' }: CountdownProps) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setLeft(until - Date.now());
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [until]);

  const p = left === null ? null : parts(left);
  const label = p ? `Faltan ${p.d} días, ${p.h} horas y ${p.m} minutos` : 'Cuenta regresiva';

  if (variant === 'boxes') {
    // Estilo "reloj de paletas": cajas oscuras, números grandes partidos por una línea, dos puntos entre medio.
    const cells: [string, string][] = [
      [p ? pad(p.d) : '––', p?.d === 1 ? 'Día' : 'Días'],
      [p ? pad(p.h) : '––', 'Horas'],
      [p ? pad(p.m) : '––', 'Min'],
      [p ? pad(p.s) : '––', 'Seg'],
    ];
    return (
      <div role="timer" aria-label={label} className={`flex items-start gap-1 md:gap-1.5 ${className}`}>
        {cells.map(([n, l], i) => (
          <div key={l} aria-hidden="true" className="flex items-start gap-1 md:gap-1.5">
            {i > 0 && <span className="display flip-colon text-[26px] leading-[52px] md:text-[34px] md:leading-[66px]">:</span>}
            <div className="flex flex-col items-center">
              <span className="flip-card display grid h-[52px] min-w-[50px] place-items-center rounded-[10px] px-1.5 text-[34px] tabular-nums md:h-[66px] md:min-w-[64px] md:text-[44px]">
                {n}
              </span>
              <span className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.08em] md:text-[11px]">{l}</span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <span role="timer" aria-label={label} className={`tabular-nums ${className}`}>
      <span aria-hidden="true">{p ? `${p.d}d ${pad(p.h)}h ${pad(p.m)}m ${pad(p.s)}s` : '–d –h –m –s'}</span>
    </span>
  );
}
