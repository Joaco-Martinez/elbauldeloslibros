'use client';

import { useState, type CSSProperties } from 'react';
import { track } from '@/lib/analytics';
import { formatPrice } from '@/lib/formatPrice';
import { CUOTAS, ENVIO_SAGA, getSaga, mensajeSaga, valorCuota, type EntregaSaga, type PagoSaga } from '@/lib/sagas';
import { whatsappUrl } from '@/lib/site';

function Opcion({
  name,
  checked,
  onChange,
  titulo,
  detalle,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  titulo: string;
  detalle: string;
}) {
  return (
    <label
      className={`flex min-h-[64px] cursor-pointer items-center gap-3 rounded-[14px] border-2 px-4 py-3 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-forest ${
        checked ? 'border-forest bg-forest text-cream' : 'border-ink bg-cream hover:border-forest'
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-5 w-5 shrink-0 accent-[var(--color-mustard)]" />
      <span className="leading-tight">
        <span className="block text-[15px] font-bold">{titulo}</span>
        <span className="mt-1 block text-[13px] font-medium">{detalle}</span>
      </span>
    </label>
  );
}

/** Elige pago y envío, y abre WhatsApp con el pedido escrito. El cliente completa sus datos ahí. */
export function PedirSaga({ sagaId }: { sagaId: string }) {
  const [pago, setPago] = useState<PagoSaga>('transferencia');
  const [entrega, setEntrega] = useState<EntregaSaga>('sucursal');
  const saga = getSaga(sagaId);
  if (!saga) return null;
  const total = pago === 'transferencia' ? saga.precio : saga.enCuotas;

  return (
    <div className="rounded-card bg-beige p-5 md:p-7">
      <fieldset>
        <legend className="text-[17px] font-bold">¿Cómo querés pagar?</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Opcion name="pago" checked={pago === 'transferencia'} onChange={() => setPago('transferencia')} titulo="Transferencia" detalle={`${formatPrice(saga.precio)} en un pago`} />
          <Opcion
            name="pago"
            checked={pago === 'cuotas'}
            onChange={() => setPago('cuotas')}
            titulo={`${CUOTAS} cuotas fijas de ${formatPrice(valorCuota(saga))}`}
            detalle={`${formatPrice(saga.enCuotas)} en total, con Mercado Pago`}
          />
        </div>
      </fieldset>

      <fieldset className="mt-6">
        <legend className="text-[17px] font-bold">¿Dónde la recibís?</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Opcion name="entrega" checked={entrega === 'sucursal'} onChange={() => setEntrega('sucursal')} titulo="Sucursal de Andreani" detalle={`Aprox. ${formatPrice(ENVIO_SAGA.costo.sucursal)}, se paga aparte`} />
          <Opcion name="entrega" checked={entrega === 'domicilio'} onChange={() => setEntrega('domicilio')} titulo="A domicilio" detalle={`Aprox. ${formatPrice(ENVIO_SAGA.costo.domicilio)}, se paga aparte`} />
        </div>
      </fieldset>

      <div className="mt-6 border-t-[1.5px] border-ink pt-5" aria-live="polite">
        <p className="flex items-baseline justify-between gap-4 text-[17px] font-bold">
          <span>Ahora pagás la saga</span>
          <span className="display text-[28px] text-brick">{formatPrice(total)}</span>
        </p>
        <p className="mt-1 text-[14px] font-medium">
          Después, el envío a Andreani: aprox. {formatPrice(ENVIO_SAGA.costo[entrega])}. Te mandamos el link.
        </p>
      </div>

      <a
        href={whatsappUrl(mensajeSaga(saga, pago, entrega))}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('begin_checkout', { value: total, items: [{ id: `saga-${saga.id}`, name: `Saga ${saga.nombre}`, price: total, category: 'Sagas' }] })}
        className="btn mt-5 h-14 w-full bg-forest px-5 text-[16px] text-cream"
        style={{ '--ring': 'var(--color-forest)' } as CSSProperties}
      >
        Pedir por WhatsApp
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </a>
      <p className="mt-3 text-center text-[13px] font-medium">Se abre el mensaje ya escrito. Completás tus datos y lo enviás.</p>
    </div>
  );
}
