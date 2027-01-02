import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TrackViewItem } from '@/components/analytics/TrackViewItem';
import { PedirSaga } from '@/components/sagas/PedirSaga';
import { TapasSaga } from '@/components/sagas/TapasSaga';
import { Button } from '@/components/ui/Button';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { formatPrice } from '@/lib/formatPrice';
import { CUOTAS, ENVIO_SAGA, getSaga, SAGAS, SAGAS_PUBLICADAS, SAGAS_VISIBLES, tapaSaga, valorCuota } from '@/lib/sagas';
import { pageSeo } from '@/lib/seo';

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SAGAS.map((s) => ({ id: s.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const saga = getSaga((await params).id);
  if (!saga || !SAGAS_VISIBLES) return {};
  const title = `Saga ${saga.nombre} completa`;
  const description = `Los ${saga.libros.length} libros de ${saga.nombre}, de ${saga.autora}, a ${formatPrice(saga.precio)} con transferencia o en ${CUOTAS} cuotas fijas. Envío a todo el país.`;
  return {
    title,
    description,
    ...pageSeo(`/sagas/${saga.id}`, { title, description, image: saga.foto ? { url: saga.foto.src, alt: saga.foto.alt } : { url: tapaSaga(saga, 0), alt: `Tapa de ${saga.libros[0]}` } }),
    ...(SAGAS_PUBLICADAS ? {} : { robots: { index: false } }),
  };
}

export default async function SagaPage({ params }: Props) {
  const saga = getSaga((await params).id);
  if (!saga || !SAGAS_VISIBLES) notFound();

  const pasos = [
    ['Pedila por WhatsApp', 'Elegís pago y envío acá, completás tus datos en el mensaje y lo mandás.'],
    ['Pagás la saga', `Te pasamos los datos para transferir o el link de Mercado Pago para las ${CUOTAS} cuotas.`],
    ['Pagás el envío', 'Te mandamos un link de Andreani. Se paga ahí, con tarjeta o Mercado Pago.'],
    ['Te la despachamos', `Sale en ${ENVIO_SAGA.despacho} desde que se confirma el pago. Andreani tarda unos ${ENVIO_SAGA.andreani} más.`],
  ];

  return (
    <>
      {!SAGAS_PUBLICADAS && (
        <p role="status" className="bg-mustard px-4 py-2 text-center text-[13px] font-bold text-forest">
          Borrador: esta página todavía no se ve en la web.
        </p>
      )}
      <section aria-labelledby="saga-title" className="bg-brick text-cream">
        <div className="container-site pb-12 pt-4 md:pb-14">
          <Link href="/sagas" className="focus-ring inline-flex items-center gap-1.5 rounded-sm text-[13px] font-bold underline-offset-4 hover:underline">
            <span aria-hidden="true">←</span> Sagas
          </Link>
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-center gap-y-8 md:mt-8 md:grid-cols-12 md:gap-x-8">
            {saga.foto ? (
              <div className="relative aspect-[1.226] overflow-hidden rounded-[22px] bg-forest md:col-span-6 md:rounded-[28px]">
                <Image src={saga.foto.src} alt={saga.foto.alt} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
              </div>
            ) : (
              <div className="rounded-[22px] bg-forest px-[8%] py-[9%] md:col-span-6 md:rounded-[28px]">
                <TapasSaga saga={saga} priority />
              </div>
            )}
            <div className="md:col-span-6">
              <h1 id="saga-title" className="display t-book">
                {saga.nombre}.
              </h1>
              <p className="mt-4 text-[16px] font-medium">
                Saga completa · {saga.libros.length} libros · {saga.formato}
              </p>
              <p className="lede mt-4 !max-w-[46ch]">{saga.bajada}</p>
              <div className="mt-6 inline-block rounded-[18px] bg-forest px-6 py-4">
                <p className="display text-[clamp(2.2rem,3.8vw,3.2rem)] text-mustard">{formatPrice(saga.precio)}</p>
                <p className="mt-1 text-[14px] font-bold">con transferencia</p>
              </div>
              <p className="mt-3 text-[16px] font-bold">
                o {CUOTAS} cuotas fijas de {formatPrice(valorCuota(saga))} ({formatPrice(saga.enCuotas)} en total)
              </p>
              <Button href="#pedir" variant="gold" className="mt-6 h-14 w-full text-[16px] sm:w-auto sm:px-8">
                Pedir esta saga
              </Button>
            </div>
          </div>
        </div>
      </section>
      <WaveDivider top="brick" band="mustard" bottom="cream" variant={2} />

      <section aria-labelledby="libros-title" className="bg-cream pb-[var(--section-pad)] pt-10 text-ink">
        <div className="container-site">
          <h2 id="libros-title" className="display t-section text-brick">
            Los {saga.libros.length} libros.
          </h2>
          <ol className={`mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 ${saga.libros.length > 7 ? 'lg:grid-cols-6' : saga.libros.length > 5 ? 'lg:grid-cols-7' : 'lg:grid-cols-5'}`}>
            {saga.libros.map((titulo, i) => (
              <li key={titulo}>
                <div className="relative aspect-[0.65] overflow-hidden rounded-[6px] shadow-md">
                  <Image src={tapaSaga(saga, i)} alt="" fill sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 45vw" className="object-cover" />
                </div>
                <p className="mt-3 text-[14px] font-bold leading-snug">
                  {i + 1}. {titulo}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="pedir" aria-labelledby="pedir-title" className="scroll-mt-4 bg-cream pb-[var(--section-pad)] text-ink">
        <div className="container-site grid grid-cols-[minmax(0,1fr)] gap-10 md:grid-cols-12">
          <div className="md:col-span-7">
            <h2 id="pedir-title" className="display t-section text-brick">
              Pedí tu saga.
            </h2>
            <div className="mt-6">
              <PedirSaga sagaId={saga.id} />
            </div>
          </div>
          <div className="md:col-span-5">
            <h2 className="display t-category text-brick">Cómo sigue.</h2>
            <ol className="mt-6 space-y-5">
              {pasos.map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="display grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest text-[19px] text-cream">{i + 1}</span>
                  <div>
                    <p className="text-[16px] font-bold">{t}</p>
                    <p className="mt-1 text-[14px] font-medium leading-snug">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />

      <section aria-labelledby="saber-title" className="section-pad bg-forest text-cream">
        <div className="container-site">
          <h2 id="saber-title" className="display t-section">
            Antes de pedirla.
          </h2>
          <dl className="mt-8 grid gap-x-10 gap-y-7 md:grid-cols-2">
            {[
              ['¿De dónde sale?', `De ${ENVIO_SAGA.origen}, por Andreani, a todo el país. No tiene retiro en persona.`],
              ['¿La puedo sumar a un pedido de otros libros?', 'No. Las sagas salen de otro lugar, así que van en un pedido y un envío aparte.'],
              ['¿Suma regalos?', 'No. La promo de regalos por transferencia es para los libros del catálogo, no para las sagas.'],
            ].map(([q, a]) => (
              <div key={q}>
                <dt className="text-[17px] font-bold">{q}</dt>
                <dd className="mt-1.5 text-[15px] font-medium leading-snug">{a}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 text-[14px] font-medium">
            Mirá también{' '}
            <Link href="/cambios-y-devoluciones" className="focus-ring rounded-sm font-bold underline underline-offset-2">
              cambios y devoluciones
            </Link>
            .
          </p>
        </div>
      </section>
      <TrackViewItem item={{ id: `saga-${saga.id}`, name: `Saga ${saga.nombre}`, price: saga.precio, category: 'Sagas' }} />
      <WaveDivider top="forest" bottom="cream" variant={0} />
    </>
  );
}
