import { getBook } from '@/data/books';
import { YMD_RE, ventasStore, type VentaManual } from '@/lib/finanzas/datos';
import { isNavidad, regaloDe } from '@/lib/navidad';
import { sendRegalosVenta, type MailResult } from '@/lib/notify';
import { baulDe, codigoDe } from '@/lib/regalos';

/**
 * Regalos de una venta cargada a mano (Facebook, Instagram, WhatsApp…).
 * No se suman solos: el equipo los acredita desde el libro de ventas con el mail del cliente.
 * Quedan guardados en la misma venta, así si se borra la venta el regalo deja de contar (igual que un pedido cancelado).
 */

const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** Cuánto suma esta venta (0 = no corresponde). Mismas reglas que la web: transferencia y durante la promo. */
export function regaloDeVenta(v: Pick<VentaManual, 'canal' | 'pago' | 'fecha' | 'saga'> & { lineas: { id: string; qty: number }[] }): number {
  if (v.canal === 'mayorista' || v.saga || v.pago !== 'transferencia') return 0;
  if (!YMD_RE.test(v.fecha) || !isNavidad(Date.parse(`${v.fecha}T12:00:00-03:00`))) return 0;
  return v.lineas.reduce((s, l) => {
    const book = getBook(l.id);
    return s + (book ? regaloDe(book) * l.qty : 0);
  }, 0);
}

export interface RegaloVentaResult {
  error?: string;
  codigo?: string;
  monto?: number;
  disponible?: number;
  email?: string;
  mail?: MailResult;
}

/**
 * Acredita los regalos de la venta en el baúl de ese mail y le manda el código. Se puede repetir:
 * con el mismo mail solo se reenvía (no suma dos veces) y con otro mail los regalos se pasan a ese.
 * El catálogo tiene que estar cargado (loadCatalog).
 */
export async function acreditarRegaloVenta(ventaId: string, rawEmail: string, origin: string): Promise<RegaloVentaResult> {
  const email = rawEmail.trim().toLowerCase();
  if (email.length > 160 || !EMAIL_RE.test(email)) return { error: 'Revisá el mail del cliente.' };
  const venta = await ventasStore.get(ventaId);
  if (!venta) return { error: 'No encontré esa venta.' };

  const previo = venta.regalo;
  // Una vez acreditado, el monto queda fijo aunque después cambien los precios.
  const monto = previo?.monto ?? regaloDeVenta(venta);
  if (monto <= 0) return { error: 'Esta venta no suma regalos (tiene que ser por transferencia y durante la promo).' };
  if (previo && previo.email !== email) {
    const { sumado, canjeado } = await baulDe(previo.email);
    if (sumado - canjeado < monto) return { error: `Los regalos ya se usaron con ${previo.email}: no se pueden pasar a otro mail.` };
  }

  const codigo = await codigoDe(email);
  if (!previo || previo.email !== email) {
    await ventasStore.set(venta.id, { ...venta, regalo: { email, monto, at: new Date().toISOString() } });
  }
  const { disponible } = await baulDe(email);
  const nombre = venta.cliente && !venta.cliente.startsWith('@') ? venta.cliente : '';
  const mail = await sendRegalosVenta(email, { nombre, codigo, disponible, monto }, origin);
  return { codigo, monto, disponible, email, mail };
}
