import { getBook, type Book } from '@/data/books';
import { canjeDescuento, getCanje, isNavidad, regaloDe, type CanjeId } from '@/lib/navidad';

export type PaymentMethod = 'transferencia' | 'mercadopago';

/** Descuento por pagar con transferencia (para los textos "10% off"; el cálculo usa el precio con transferencia de cada libro). */
export const TRANSFER_DISCOUNT = 0.1;

export interface LineInput {
  id: string;
  qty: number;
}

export interface PricedLine {
  book: Book;
  qty: number;
  subtotal: number;
}

export interface Totals {
  lines: PricedLine[];
  subtotal: number;
  /** Descuento por transferencia (0 durante la promo de Navidad: se regala en vez de descontarse). */
  discount: number;
  /** Costo del envío (0 si es retiro / Uber o todavía no se sabe la provincia). */
  shipping: number;
  /** Navidad: regalos que suma este pedido pagando con transferencia (se acreditan al confirmar el pago). */
  regalo: number;
  /** Navidad: canje de regalos aplicado (ya validado contra el saldo en el servidor). */
  canje?: { id: CanjeId; costo: number; descuento: number };
  total: number;
}

/**
 * Calcula el pedido a partir del catálogo (nunca de precios que mande el navegador).
 * Se usa igual en el cliente (para mostrar) y en el servidor (para cobrar).
 * El 10% de la transferencia se aplica solo a los libros, no al envío.
 * Durante la promo de Navidad (lib/navidad.ts) no hay descuento: ese 10% se suma como regalo.
 */
export function computeTotals(
  items: LineInput[],
  method: PaymentMethod,
  shipping = 0,
  canjeId?: CanjeId | null,
  now = Date.now(),
): Totals {
  const lines = items.flatMap((item) => {
    const book = getBook(item.id);
    return book ? [{ book, qty: item.qty, subtotal: book.price * item.qty }] : [];
  });
  const subtotal = lines.reduce((sum, l) => sum + l.subtotal, 0);
  const navidad = isNavidad(now);
  // Con transferencia cada libro queda en su precio con transferencia (≈ 10% menos que el de lista).
  const discount =
    method === 'transferencia' && !navidad
      ? lines.reduce((sum, l) => sum + (l.book.price - l.book.precioTransferencia) * l.qty, 0)
      : 0;

  const opcion = canjeId ? getCanje(canjeId) : undefined;
  const unitPrices = lines.flatMap((l) => Array.from({ length: l.qty }, () => l.book.price));
  const canjeDesc = opcion ? canjeDescuento(opcion, unitPrices, shipping) : 0;
  const canje = opcion && canjeDesc > 0 ? { id: opcion.id, costo: opcion.costo, descuento: canjeDesc } : undefined;

  // El regalo se calcula sobre lo que se paga de libros (si el canje descuenta libros, suma un poco menos).
  const baseRegalo = method === 'transferencia' && navidad ? lines.reduce((sum, l) => sum + regaloDe(l.book) * l.qty, 0) : 0;
  const librosCanjeados = canje && canje.id !== 'envio' ? canje.descuento : 0;
  const regalo = subtotal > 0 ? Math.round((baseRegalo * (subtotal - librosCanjeados)) / subtotal) : 0;

  const total = subtotal - discount - (canje?.descuento ?? 0) + shipping;
  return { lines, subtotal, discount, shipping, regalo, ...(canje ? { canje } : {}), total };
}

export const bookCount = (items: LineInput[]) => items.reduce((n, i) => n + i.qty, 0);
