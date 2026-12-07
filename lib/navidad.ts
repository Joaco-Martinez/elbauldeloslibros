import type { Book } from '@/data/books';

/**
 * Navidad en el Baúl: "te regalamos el 10%".
 *
 * Mientras dura la promo:
 * - Todos pagan el precio de lista (el mismo con transferencia que con Mercado Pago).
 * - Pagando con transferencia, la diferencia que antes era descuento (precio de lista − precio con transferencia)
 *   se suma como REGALOS al baúl del cliente, cuando se confirma el pago.
 * - Los regalos se canjean (uno por compra) por las opciones de CANJES, hasta CANJE_FIN.
 *
 * Cuando termina (PROMO_FIN), la web vuelve sola al 10% off con transferencia y al estilo de siempre
 * (las páginas se rearman como mucho en una hora). Los regalos ya sumados se pueden seguir canjeando hasta CANJE_FIN.
 *
 * Para cambiar fechas o canjes, tocá solo este archivo.
 */

/** Último momento de la promo (hora de Argentina): Reyes, 6 de enero de 2027. */
export const PROMO_FIN = Date.parse('2027-01-06T23:59:59-03:00');

/** Hasta cuándo se pueden canjear los regalos sumados. */
export const CANJE_FIN = Date.parse('2027-03-31T23:59:59-03:00');

export const PROMO_FIN_TEXTO = '6 de enero';
export const CANJE_FIN_TEXTO = '31 de marzo de 2027';

/** ¿Está corriendo la promo de Navidad? */
export const isNavidad = (now = Date.now()) => now <= PROMO_FIN;

/** ¿Se pueden canjear regalos? */
export const canjeAbierto = (now = Date.now()) => now <= CANJE_FIN;

/** Regalo que suma un ejemplar pagando con transferencia (lo que antes era el 10% off). */
export const regaloDe = (book: Pick<Book, 'price' | 'precioTransferencia'>) => Math.max(0, book.price - book.precioTransferencia);

export type CanjeId = 'envio' | 'descuento' | 'libro';

export interface CanjeOpcion {
  id: CanjeId;
  /** Lo que se ve en la tarjeta. */
  titulo: string;
  /** Explicación corta. */
  detalle: string;
  /** Regalos que se descuentan del baúl al canjearlo. */
  costo: number;
  /** Tope de lo que se descuenta del pedido (para envío y libro). */
  tope: number;
}

/** El catálogo de regalos. Un canje por compra. */
export const CANJES: CanjeOpcion[] = [
  {
    id: 'envio',
    titulo: 'Envío gratis',
    detalle: 'Te regalamos el envío por Correo Argentino (hasta $ 8.600, lo que sale a sucursal).',
    costo: 6000,
    tope: 8600,
  },
  {
    id: 'descuento',
    titulo: '$ 5.000 de descuento',
    detalle: 'Se descuentan $ 5.000 de los libros de tu compra.',
    costo: 5000,
    tope: 5000,
  },
  {
    id: 'libro',
    titulo: 'Un libro de regalo',
    detalle: 'El libro más caro de tu compra va de regalo (hasta $ 20.000).',
    costo: 16000,
    tope: 20000,
  },
];

export const getCanje = (id: unknown) => CANJES.find((c) => c.id === id);

/** Qué regalos alcanzan con este saldo y cuál es el próximo (el más barato que todavía no alcanza). */
export function estadoBaul(disponible: number) {
  const porCosto = [...CANJES].sort((a, b) => a.costo - b.costo);
  const alcanzan = porCosto.filter((c) => disponible >= c.costo);
  const proximo = porCosto.find((c) => disponible < c.costo);
  return { alcanzan, proximo: proximo ? { canje: proximo, falta: proximo.costo - disponible } : null };
}

/**
 * Avisos automáticos por mail a quien tiene regalos sin canjear (los manda el cron diario).
 * A cada cliente le llega cada aviso una sola vez; si se juntan, solo el más reciente.
 */
export const AVISOS = [
  { id: 'fin-promo', desde: Date.parse('2027-01-07T09:00:00-03:00') },
  { id: 'falta-un-mes', desde: Date.parse('2027-03-01T09:00:00-03:00') },
  { id: 'ultima-semana', desde: Date.parse('2027-03-24T09:00:00-03:00') },
] as const;
export type AvisoId = (typeof AVISOS)[number]['id'];

/** El aviso que corresponde hoy (el último cuya fecha ya llegó), o null. */
export const avisoVigente = (now = Date.now()) =>
  now > CANJE_FIN ? null : ([...AVISOS].reverse().find((a) => now >= a.desde) ?? null);

/**
 * Cuánto descuenta un canje en un pedido concreto (0 = no aplica).
 * `books`: precio unitario de cada ejemplar del pedido; `shipping`: costo del envío.
 */
export function canjeDescuento(canje: CanjeOpcion, unitPrices: number[], shipping: number): number {
  const booksTotal = unitPrices.reduce((s, p) => s + p, 0);
  switch (canje.id) {
    case 'envio':
      return Math.min(shipping, canje.tope);
    case 'descuento':
      return Math.min(booksTotal, canje.tope);
    case 'libro':
      return Math.min(Math.max(0, ...unitPrices), canje.tope);
  }
}

/** Formato del código del baúl: BAUL-XXXXXX (sin letras que se confunden). */
export const CODIGO_RE = /^BAUL-[2-9A-HJ-NP-Z]{6}$/;
export const normalizarCodigo = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '').replace(/^BAUL(?!-)/, 'BAUL-');
