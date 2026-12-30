import Link from 'next/link';
import type { CSSProperties } from 'react';
import { TapasSaga } from '@/components/sagas/TapasSaga';
import { formatPrice } from '@/lib/formatPrice';
import { CUOTAS, SAGAS, SAGAS_VISIBLES, valorCuota } from '@/lib/sagas';

/** Lo primero del inicio: las sagas. Mismo fondo que el encabezado y el hero, así se lee todo junto. */
export function SagasHome() {
  if (!SAGAS_VISIBLES) return null;
  return (
    <section aria-labelledby="sagas-home-title" className="bg-brick text-cream">
      <div className="container-site pb-14 pt-5 md:pb-16 md:pt-7">
        <h2 id="sagas-home-title" className="display t-section">
          Sagas completas.
        </h2>
        <ul className="mt-5 grid gap-5 sm:grid-cols-2 md:mt-6 md:gap-6 lg:grid-cols-3">
          {SAGAS.map((saga) => (
            <li key={saga.id}>
              <Link
                href={`/sagas/${saga.id}`}
                className="focus-ring group block h-full rounded-[22px] bg-forest px-5 pb-5 pt-6 md:px-7 md:pb-6"
                style={{ '--ring': 'var(--color-cream)' } as CSSProperties}
              >
                <div className="mx-auto max-w-[430px]">
                  <TapasSaga saga={saga} priority />
                </div>
                <div className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                  <div>
                    <h3 className="display text-[26px] md:text-[30px]">{saga.nombre}</h3>
                    <p className="mt-2 text-[14px] font-medium">
                      {saga.libros.length} libros · {CUOTAS} cuotas fijas de {formatPrice(valorCuota(saga))}
                    </p>
                  </div>
                  <p className="whitespace-nowrap rounded-full bg-mustard px-4 py-2.5 text-[15px] font-bold leading-none text-forest transition-colors group-hover:bg-cream">
                    {formatPrice(saga.precio)}{' '}
                    <span aria-hidden="true" className="inline-block transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
