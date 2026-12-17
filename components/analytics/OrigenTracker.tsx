'use client';

import { useEffect } from 'react';
import type { Origen } from '@/lib/canales';

const KEY = 'bdl_origen';
/** El origen vale 30 días (si vuelve después sin link, cuenta como directo). */
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

/**
 * Anota de dónde llegó el visitante (links con utm_* o la página anterior) para saber
 * por qué canal vendemos. Se guarda solo en su navegador y viaja con el pedido.
 * Si después entra directo, se conserva el último origen conocido.
 */
export function OrigenTracker() {
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const p = url.searchParams;
      let referrer: string | undefined;
      if (document.referrer) {
        const host = new URL(document.referrer).hostname.replace(/^www\./, '');
        if (host && host !== url.hostname.replace(/^www\./, '')) referrer = host;
      }
      const source = p.get('utm_source') ?? (p.get('fbclid') ? 'facebook' : p.get('gclid') ? 'google' : undefined);
      if (!source && !referrer) return;
      const origen: Origen = {
        source: source ?? undefined,
        medium: p.get('utm_medium') ?? (p.get('gclid') ? 'cpc' : undefined),
        campaign: p.get('utm_campaign') ?? undefined,
        referrer,
        landing: url.pathname,
        at: new Date().toISOString(),
      };
      localStorage.setItem(KEY, JSON.stringify(origen));
    } catch {
      // Sin localStorage (modo privado, etc.): no pasa nada.
    }
  }, []);
  return null;
}

/** Origen guardado (para mandarlo con el pedido). */
export function readOrigen(): Origen | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const o = JSON.parse(raw) as Origen;
    if (o.at && Date.now() - Date.parse(o.at) > MAX_AGE) return undefined;
    return o;
  } catch {
    return undefined;
  }
}
