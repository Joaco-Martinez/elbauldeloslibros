import { formatPrice } from '@/lib/formatPrice';
import { notifyReceipt } from '@/lib/notify';
import { orderStore } from '@/lib/orderStore';
import type { Order } from '@/lib/orderTypes';
import { pushAdmin } from '@/lib/push';
import { saveReceipt, type Receipt } from '@/lib/receipts';

/** Foto o PDF del comprobante: con 4 MB alcanza y sobra. */
export const RECEIPT_MAX_BYTES = 4 * 1024 * 1024;
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

/** Por qué no se le puede cargar un comprobante a este pedido (o null si se puede). */
export function receiptBlocker(order: Order): string | null {
  if (order.method !== 'transferencia') return 'Este pedido no es por transferencia.';
  if (order.status === 'cancelado') return 'Este pedido está cancelado.';
  return null;
}

/**
 * Guarda el comprobante de transferencia del pedido, lo anota en el historial y avisa (mail con el archivo + push).
 * `via`: de dónde vino (sale en el historial del pedido).
 */
export async function recordReceipt(order: Order, receipt: Receipt, origin: string, via: 'web' | 'instagram'): Promise<Order> {
  await saveReceipt(order.id, receipt);
  const now = new Date().toISOString();
  const first = !order.receiptAt;
  const where = via === 'instagram' ? 'por Instagram' : 'desde la web';
  const updated: Order = {
    ...order,
    receiptAt: now,
    updatedAt: now,
    history: [
      ...order.history,
      {
        status: order.status,
        at: now,
        note: first ? `El cliente mandó el comprobante de transferencia ${where}.` : `El cliente mandó otro comprobante ${where}.`,
      },
    ],
  };
  await orderStore.save(updated);
  await Promise.all([
    notifyReceipt(updated, origin, receipt),
    pushAdmin({
      title: `🧾 Comprobante · ${formatPrice(order.total)}`,
      body: `${order.customer.nombre} mandó el comprobante ${where}. Fijate que haya entrado y confirmá el pago.`,
      url: `/admin/pedidos/${encodeURIComponent(order.id)}`,
      tag: `comprobante-${order.id}`,
    }),
  ]);
  return updated;
}
