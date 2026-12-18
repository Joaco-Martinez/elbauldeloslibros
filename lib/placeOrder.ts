import { revalidatePath } from 'next/cache';
import { maybeExpireUnpaidOrders } from '@/lib/expireOrders';
import { formatPrice } from '@/lib/formatPrice';
import { createCheckout } from '@/lib/mercadopago';
import { notifyNewOrder, type MailResult } from '@/lib/notify';
import { orderStore } from '@/lib/orderStore';
import type { Order } from '@/lib/orderTypes';
import { pushAdmin } from '@/lib/push';
import { releaseStock, reserveStock } from '@/lib/stock';

export type PlaceResult =
  | { ok: true; order: Order; mail: { shop: MailResult; customer: MailResult }; redirectUrl?: string }
  | { ok: false; status: number; error: string };

/**
 * Registra un pedido ya armado (createOrder), igual venga de la web o del agente de Instagram:
 * descuenta stock, arma el pago de Mercado Pago si corresponde, lo guarda y avisa (mail + push).
 */
export async function placeOrder(order: Order, origin: string): Promise<PlaceResult> {
  // Descontar stock antes de seguir: si no alcanza, no hay pedido.
  const reservation = await reserveStock(order.lines);
  if (!reservation.ok) return { ok: false, status: 409, error: reservation.error };
  order.stockReserved = reservation.reserved;

  // Mercado Pago: si no se puede iniciar el pago, se devuelve el stock.
  let redirectUrl: string | undefined;
  if (order.method === 'mercadopago') {
    const checkout = await createCheckout(order, origin);
    if (!checkout.ok) {
      await releaseStock(order.stockReserved);
      return { ok: false, status: 503, error: checkout.error };
    }
    redirectUrl = checkout.checkoutUrl;
    order.mpInitPoint = checkout.checkoutUrl;
    order.mpOrderId = checkout.mpOrderId;
  }

  try {
    await orderStore.save(order);
  } catch (err) {
    console.error('[pedidos] No se pudo guardar el pedido', order.id, err);
    await releaseStock(order.stockReserved);
    return { ok: false, status: 500, error: 'No pudimos registrar el pedido. Probá de nuevo en un rato.' };
  }

  // Si algún libro se quedó en 0, el sitio deja de mostrarlo.
  if (order.stockReserved.length > 0) {
    try {
      revalidatePath('/', 'layout');
    } catch (err) {
      console.warn('[pedidos] No se pudo refrescar el catálogo', err);
    }
  }

  const [mail] = await Promise.all([
    notifyNewOrder(order, origin),
    pushAdmin({
      title: `${order.instagram ? '📸 Pedido por Instagram' : '🛒 Pedido nuevo'} · ${formatPrice(order.total)}`,
      body: `${order.customer.nombre} · ${order.lines.map((l) => `${l.qty > 1 ? `${l.qty}× ` : ''}${l.title}`).join(', ')} · ${
        order.method === 'transferencia' ? 'Transferencia' : 'Mercado Pago'
      }`,
      url: `/admin/pedidos/${encodeURIComponent(order.id)}`,
      tag: `pedido-${order.id}`,
    }),
  ]);

  // De paso, libera lo que quedó reservado sin pagar más de 24 h (como mucho cada 10 min).
  await maybeExpireUnpaidOrders(origin).catch((err) => console.error('[pedidos] Error revisando vencimientos', err));

  return { ok: true, order, mail, ...(redirectUrl ? { redirectUrl } : {}) };
}
