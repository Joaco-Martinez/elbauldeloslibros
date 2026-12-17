import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { forgetCartsOf } from '@/lib/abandonedCarts';
import { loadCatalog } from '@/lib/catalog';
import { maybeExpireUnpaidOrders } from '@/lib/expireOrders';
import { createCheckout } from '@/lib/mercadopago';
import { notifyNewOrder } from '@/lib/notify';
import { orderStore } from '@/lib/orderStore';
import { canjeAbierto, getCanje } from '@/lib/navidad';
import { createOrder, parseOrderRequest } from '@/lib/orders';
import { baulDe, emailDeCodigo } from '@/lib/regalos';
import { releaseStock, reserveStock } from '@/lib/stock';
import { getCostMap } from '@/lib/finanzas/costos';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  }

  await loadCatalog(); // libros cargados en el panel (precios al día)
  const parsed = parseOrderRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { items, customer, method, delivery, canje, origen } = parsed.data;

  // Canje de regalos: el código tiene que existir y el baúl tener saldo (se cuenta en el servidor, nunca en el navegador).
  let canjeValidado: { id: NonNullable<typeof canje>['id']; email: string } | null = null;
  if (canje) {
    if (!canjeAbierto()) return NextResponse.json({ error: 'El plazo para canjear regalos ya terminó.' }, { status: 400 });
    const owner = await emailDeCodigo(canje.codigo);
    if (!owner) return NextResponse.json({ error: 'No encontramos ese código de regalos. Revisalo.' }, { status: 400 });
    const baul = await baulDe(owner);
    if (baul.disponible < getCanje(canje.id)!.costo) {
      return NextResponse.json({ error: 'No te alcanzan los regalos para ese canje.' }, { status: 400 });
    }
    canjeValidado = { id: canje.id, email: owner };
  }

  const order = createOrder(items, customer, method, delivery, canjeValidado);
  if (order.lines.length === 0) {
    return NextResponse.json({ error: 'El carrito está vacío.' }, { status: 400 });
  }
  // Para el panel de números: costo de cada libro hoy y de dónde llegó el cliente.
  try {
    const costos = await getCostMap();
    order.lines = order.lines.map((l) => (costos[l.id] ? { ...l, unitCost: costos[l.id] } : l));
  } catch (err) {
    console.error('[pedidos] No se pudieron leer los costos', err);
  }
  if (origen) order.origen = origen;
  if (canje && !order.canje) {
    return NextResponse.json({ error: 'Ese canje no aplica a este pedido (por ejemplo, envío gratis sin envío).' }, { status: 400 });
  }
  if (order.total <= 0) {
    return NextResponse.json(
      { error: 'Con el canje el pedido queda en $ 0: sumá otro libro o escribinos por WhatsApp y lo armamos.' },
      { status: 400 },
    );
  }

  // Descontar stock antes de seguir: si no alcanza, no hay pedido.
  const reservation = await reserveStock(order.lines);
  if (!reservation.ok) return NextResponse.json({ error: reservation.error }, { status: 409 });
  order.stockReserved = reservation.reserved;

  const origin = process.env.SITE_URL?.trim().replace(/\/$/, '') || new URL(request.url).origin;

  // Mercado Pago: si no se puede iniciar el pago, se devuelve el stock.
  let redirectUrl: string | undefined;
  if (method === 'mercadopago') {
    const checkout = await createCheckout(order, origin);
    if (!checkout.ok) {
      await releaseStock(order.stockReserved);
      return NextResponse.json({ error: checkout.error }, { status: 503 });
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
    return NextResponse.json({ error: 'No pudimos registrar el pedido. Probá de nuevo en un rato.' }, { status: 500 });
  }

  // Compró: sus carritos guardados (este checkout o uno anterior con el mismo email) ya no están abandonados.
  await forgetCartsOf((body as { draftId?: unknown }).draftId, order.customer.email).catch((err) =>
    console.error('[pedidos] No se pudo borrar el carrito', err),
  );

  // Si algún libro se quedó en 0, el sitio deja de mostrarlo.
  if (order.stockReserved.length > 0) revalidatePath('/', 'layout');

  const mail = await notifyNewOrder(order, origin);

  // De paso, libera lo que quedó reservado sin pagar más de 24 h (como mucho cada 10 min).
  await maybeExpireUnpaidOrders(origin);

  return NextResponse.json({
    orderId: order.id,
    token: order.token,
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    regalo: order.regalo ?? 0,
    canjeDescuento: order.canje?.descuento ?? 0,
    emailSent: mail.customer === 'sent',
    ...(redirectUrl ? { redirectUrl } : {}),
  });
}
