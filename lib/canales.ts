/**
 * Canales de venta: de dónde llegó cada cliente.
 * - Pedidos de la web: se deduce de los parámetros utm_* del link o de la página de la que vino (referrer).
 * - Ventas cargadas a mano en /admin/ventas: se elige el canal en el formulario.
 */

export const CANALES = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  google: 'Google',
  tiktok: 'TikTok',
  mercadolibre: 'Mercado Libre',
  presencial: 'En persona / feria',
  mayorista: 'Mayorista',
  directo: 'Web directa',
  otro: 'Otro',
} as const;

export type Canal = keyof typeof CANALES;

export const isCanal = (v: unknown): v is Canal => typeof v === 'string' && v in CANALES;

/** Lo que guarda el navegador cuando alguien entra a la web (components/analytics/OrigenTracker.tsx). */
export interface Origen {
  source?: string;
  medium?: string;
  campaign?: string;
  /** Dominio de la página de la que vino (ej. "l.instagram.com"). */
  referrer?: string;
  /** Primera página que vio. */
  landing?: string;
  /** ISO */
  at?: string;
}

const clean = (v: unknown, max = 80) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max).replace(/[^\w.\-/ áéíóúñ]/gi, '') : undefined;

/** Valida lo que manda el navegador (nunca se confía: solo texto corto). */
export function parseOrigen(raw: unknown): Origen | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const o: Origen = {
    source: clean(r.source)?.toLowerCase(),
    medium: clean(r.medium)?.toLowerCase(),
    campaign: clean(r.campaign),
    referrer: clean(r.referrer)?.toLowerCase(),
    landing: clean(r.landing, 120),
    at: typeof r.at === 'string' && !Number.isNaN(Date.parse(r.at)) ? new Date(r.at).toISOString() : undefined,
  };
  for (const k of Object.keys(o) as (keyof Origen)[]) if (o[k] === undefined) delete o[k];
  return Object.keys(o).length ? o : undefined;
}

const RULES: [RegExp, Canal][] = [
  [/instagram|^ig$/, 'instagram'],
  [/facebook|^fb$|fb\.com|messenger/, 'facebook'],
  [/whatsapp|wa\.me|^wa$|wssp|wpp/, 'whatsapp'],
  [/google|gclid|youtube/, 'google'],
  [/tiktok/, 'tiktok'],
  [/mercadolibre|meli/, 'mercadolibre'],
];

/** Canal de un pedido de la web a partir de su origen. Sin datos = "Web directa". */
export function canalDeOrigen(o: Origen | undefined): Canal {
  if (!o) return 'directo';
  for (const text of [o.source, o.referrer]) {
    if (!text) continue;
    for (const [re, canal] of RULES) if (re.test(text)) return canal;
  }
  return o.source || o.referrer ? 'otro' : 'directo';
}

/** ¿Vino por un anuncio pago? (utm_medium=cpc/paid/ads…, o links de anuncios de Meta/Google). */
export function esPago(o: Origen | undefined) {
  return Boolean(o?.medium && /cpc|ppc|paid|ads?$|pago|sponsored/.test(o.medium));
}
