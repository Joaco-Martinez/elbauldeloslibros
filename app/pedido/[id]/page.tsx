import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHero } from '@/components/checkout/PageHero';
import { OrderSummary } from '@/components/pedido/OrderSummary';
import { ReceiptUpload } from '@/components/pedido/ReceiptUpload';
import { Timeline } from '@/components/pedido/Timeline';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { Button } from '@/components/ui/Button';
import { EXPIRED_DETAIL, FLOW, etaInfo, statusHeadline, stepIndex } from '@/lib/orderStatus';
import { orderStore } from '@/lib/orderStore';
import { restoreCartUrl } from '@/lib/receipt';
import { WHATSAPP_DISPLAY, whatsappUrl } from '@/lib/site';
import { safeEqual } from '@/lib/tokenCompare';
import { formatPrice } from '@/lib/formatPrice';
import { CANJE_FIN_TEXTO } from '@/lib/navidad';
import { baulDe, codigoDe, sumaRegalos } from '@/lib/regalos';

export const metadata: Metadata = {
  title: 'Seguimiento de tu pedido',
  robots: { index: false },
};

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PedidoPage({ params, searchParams }: Props) {
  const { id } = await params;
  const t = (await searchParams).t;
  const token = Array.isArray(t) ? t[0] : t;

  const order = await orderStore.get(decodeURIComponent(id));
  // Sin la clave del link, se comporta como si el pedido no existiera.
  if (!order || !token || !safeEqual(token, order.token)) notFound();

  const eta = etaInfo(order);
  const step = stepIndex(order.status);
  const needsReceipt = order.method === 'transferencia' && order.status === 'recibido';
  // Navidad: con el pago confirmado, el cliente ve su código y lo que tiene para canjear.
  const baul = sumaRegalos(order)
    ? await Promise.all([codigoDe(order.customer.email), baulDe(order.customer.email)])
        .then(([codigo, b]) => ({ codigo, disponible: b.disponible }))
        .catch(() => null)
    : null;

  return (
    <>
      <PageHero id="pedido-title" title={statusHeadline(order)}>
        <p className="font-bold">
          Pedido {order.id}
          {step >= 0 && ` · Paso ${step + 1} de ${FLOW.length}`}
        </p>
        {order.codigo && (
          <p className="mt-2">
            Código para volver a verlo:{' '}
            <span className="rounded-[8px] bg-cream px-2 py-0.5 font-bold tracking-[0.15em] text-brick">{order.codigo}</span>{' '}
            (en <a href="/seguimiento" className="font-bold underline underline-offset-2">/seguimiento</a>)
          </p>
        )}
      </PageHero>
      <section aria-label="Estado del pedido" className="section-pad bg-cream">
        <div className="container-site grid gap-y-12 lg:grid-cols-12 lg:gap-x-6">
          <div className="lg:col-span-7">
            {eta && (
              <p className="mb-8 rounded-card bg-mustard px-5 py-4 text-[17px] font-bold text-forest">{eta.label}</p>
            )}
            <h2 className="display t-category mb-6 text-rust">Así viene.</h2>
            <Timeline order={order} />
            {order.status === 'cancelado' && order.expiredAt && (
              <div className="mt-8 rounded-card bg-beige p-5 md:p-6">
                <p className="text-[15px] font-bold">¿Lo querés igual?</p>
                <p className="mt-1 text-[14px] font-medium leading-[1.45]">{EXPIRED_DETAIL}</p>
                <Button href={restoreCartUrl('', order.lines)} variant="gold" className="mt-4">
                  Volver a armar mi pedido
                </Button>
              </div>
            )}
            {baul && (
              <div className="mt-8 rounded-card bg-forest p-5 text-cream md:p-6">
                <p className="text-[15px] font-bold">🎁 Sumaste {formatPrice(order.regalo ?? 0)} en regalos</p>
                <p className="mt-3 text-[13px] font-medium">Tu código de regalos</p>
                <p className="display mt-1 inline-block rounded-[12px] bg-cream px-4 py-2 text-[26px] tracking-wide text-forest">{baul.codigo}</p>
                <p className="mt-3 text-[14px] font-bold">
                  Tenés <span className="text-mustard">{formatPrice(baul.disponible)}</span> para canjear hasta el {CANJE_FIN_TEXTO}.
                </p>
                <Button href="/regalos" variant="gold" size="sm" className="mt-4">
                  Ver qué podés canjear
                </Button>
              </div>
            )}
            {!baul && (order.regalo ?? 0) > 0 && order.status === 'recibido' && (
              <p className="mt-8 rounded-card bg-forest px-5 py-4 text-[14px] font-bold text-cream">
                🎁 Con este pedido sumás {formatPrice(order.regalo ?? 0)} en regalos. Se acreditan cuando confirmemos el pago.
              </p>
            )}
            {order.method === 'mercadopago' && order.status === 'recibido' && order.mpInitPoint && (
              <div className="mt-8 rounded-card bg-beige p-5 md:p-6">
                <p className="text-[15px] font-bold">Falta el pago</p>
                <p className="mt-1 text-[14px] font-medium leading-[1.45]">
                  Pagá {formatPrice(order.total)} con Mercado Pago (tarjeta, débito o dinero en cuenta). Apenas se acredita, te avisamos por mail.
                </p>
                <Button href={order.mpInitPoint} variant="gold" className="mt-4">
                  Pagar con Mercado Pago
                </Button>
              </div>
            )}
            {needsReceipt && (
              <div className="mt-8">
                <ReceiptUpload orderId={order.id} token={order.token} total={order.total} alreadySent={Boolean(order.receiptAt)} />
              </div>
            )}
            <p className="mt-10 text-[14px] font-medium">
              ¿Dudas?{' '}
              <a
                href={whatsappUrl(`Hola! Te escribo por el pedido ${order.id}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring rounded-sm font-bold underline underline-offset-2"
              >
                Escribinos por WhatsApp al {WHATSAPP_DISPLAY}
              </a>
              .
            </p>
          </div>
          <aside className="lg:col-span-5">
            <OrderSummary order={order} />
          </aside>
        </div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />
    </>
  );
}
