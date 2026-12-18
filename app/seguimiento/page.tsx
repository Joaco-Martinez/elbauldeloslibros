import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHero } from '@/components/checkout/PageHero';
import { Button } from '@/components/ui/Button';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { normalizeOrderCode, ORDER_CODE_LENGTH } from '@/lib/orderCode';
import { orderStore } from '@/lib/orderStore';
import { hitLimit } from '@/lib/rateLimit';
import { trackingUrl } from '@/lib/receipt';
import { WHATSAPP_DISPLAY, whatsappUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Seguí tu pedido',
  description: 'Escribí el código de tu pedido y mirá en qué etapa está.',
  alternates: { canonical: '/seguimiento' },
};

export const dynamic = 'force-dynamic';

/** Intentos por IP: alcanza de sobra para quien se equivoca al tipear, y hace imposible adivinar códigos ajenos. */
const MAX_TRIES = 10;
const WINDOW_SECONDS = 15 * 60;

type Props = { searchParams: Promise<{ codigo?: string | string[] }> };

export default async function SeguimientoPage({ searchParams }: Props) {
  const raw = (await searchParams).codigo;
  const typed = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  let error: string | null = null;

  if (typed) {
    const h = await headers();
    const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'sin-ip';
    const code = normalizeOrderCode(typed);
    if (await hitLimit(`seguimiento:${ip}`, MAX_TRIES, WINDOW_SECONDS)) {
      error = 'Probaste muchas veces seguidas. Esperá unos minutos y volvé a intentar, o escribinos por WhatsApp.';
    } else if (!code) {
      error = `El código tiene ${ORDER_CODE_LENGTH} letras y números (por ejemplo K7Q2MX). Revisalo en el mail del pedido o en el chat.`;
    } else {
      const order = await orderStore.getByCode(code);
      if (order) redirect(trackingUrl('', order.id, order.token));
      error = 'No encontramos un pedido con ese código. Revisá que esté bien escrito.';
    }
  }

  return (
    <>
      <PageHero id="seguimiento-title" title="Seguí tu pedido.">
        <p>Escribí el código de tu pedido: está en el mail que te mandamos y en el chat de Instagram.</p>
      </PageHero>
      <section aria-label="Buscar pedido" className="section-pad bg-cream">
        <div className="container-site">
          <form method="get" action="/seguimiento" className="mx-auto max-w-[420px]">
            <label htmlFor="codigo" className="mb-1.5 block text-[14px] font-bold">
              Código del pedido
            </label>
            <input
              id="codigo"
              name="codigo"
              required
              defaultValue={typed}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Ej. K7Q2MX"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'codigo-error' : undefined}
              className="h-14 w-full rounded-[14px] border-2 border-ink bg-cream px-4 text-center text-[22px] font-bold uppercase tracking-[0.2em] text-ink focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-forest"
            />
            {error && (
              <p id="codigo-error" role="alert" className="mt-3 text-[14px] font-bold text-brick">
                {error}
              </p>
            )}
            <Button type="submit" variant="forest" className="mt-5 w-full">
              Ver mi pedido
            </Button>
            <p className="mt-8 text-center text-[14px] font-medium">
              ¿No tenés el código?{' '}
              <a
                href={whatsappUrl('Hola! Quiero saber cómo viene mi pedido.')}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring rounded-sm font-bold underline underline-offset-2"
              >
                Escribinos por WhatsApp al {WHATSAPP_DISPLAY}
              </a>
              .
            </p>
          </form>
        </div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />
    </>
  );
}
