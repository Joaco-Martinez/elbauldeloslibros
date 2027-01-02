import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHero } from '@/components/checkout/PageHero';
import { TapasSaga } from '@/components/sagas/TapasSaga';
import { Button } from '@/components/ui/Button';
import { formatPrice } from '@/lib/formatPrice';
import { CUOTAS, SAGAS, SAGAS_PUBLICADAS, SAGAS_VISIBLES, valorCuota } from '@/lib/sagas';
import { pageSeo } from '@/lib/seo';

const nombres = new Intl.ListFormat('es', { type: 'conjunction' }).format(SAGAS.map((s) => s.nombre));
const description = `Sagas completas con envío a todo el país: ${nombres}. Transferencia o ${CUOTAS} cuotas fijas.`;

export const metadata: Metadata = {
  title: 'Sagas completas',
  description,
  ...pageSeo('/sagas', { title: 'Sagas completas', description }),
  ...(SAGAS_PUBLICADAS ? {} : { robots: { index: false } }),
};

export default function SagasPage() {
  if (!SAGAS_VISIBLES) notFound();
  return (
    <>
      <PageHero id="sagas-title" title="Sagas.">
        <p>Completas, del primer libro al último. Las pedís por WhatsApp y te las mandamos a todo el país.</p>
      </PageHero>
      <section aria-label="Sagas disponibles" className="section-pad bg-cream text-ink">
        <ul className="container-site grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {SAGAS.map((saga) => (
            <li key={saga.id} className="flex flex-col">
              <Link
                href={`/sagas/${saga.id}`}
                aria-hidden="true"
                tabIndex={-1}
                className="flex aspect-[1.35] items-center rounded-card bg-forest px-[9%]"
              >
                <TapasSaga saga={saga} priority />
              </Link>
              <h2 className="display t-category mt-6 text-brick">{saga.nombre}</h2>
              <p className="mt-2 text-[15px] font-medium">
                {saga.libros.length} libros · {saga.autora} · {saga.formato}
              </p>
              <p className="mt-4 text-[22px] font-bold">{formatPrice(saga.precio)} con transferencia</p>
              <p className="mt-1 text-[15px] font-medium">
                o {CUOTAS} cuotas fijas de {formatPrice(valorCuota(saga))} ({formatPrice(saga.enCuotas)} en total)
              </p>
              <Button href={`/sagas/${saga.id}`} variant="forest" className="mt-5 self-start">
                Ver la saga<span className="sr-only"> de {saga.nombre}</span>
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
