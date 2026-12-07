'use client';

import { useState, type FormEvent } from 'react';
import { CANJES } from '@/lib/navidad';
import { formatPrice } from '@/lib/formatPrice';

interface Saldo {
  codigo: string;
  sumado: number;
  pendiente: number;
  canjeado: number;
  disponible: number;
  abierto: boolean;
  vence: string;
}

/** "Ver mis regalos": con el código del mail muestra lo sumado, lo usado y lo que se puede canjear. */
export function SaldoForm() {
  const [codigo, setCodigo] = useState('');
  const [saldo, setSaldo] = useState<Saldo | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSaldo(null);
    try {
      const res = await fetch('/api/regalos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? 'No pudimos consultar tus regalos.');
      else setSaldo(data as Saldo);
    } catch {
      setError('No pudimos consultar tus regalos. Probá de nuevo en un rato.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1 text-[13px] font-bold">
          Tu código de regalos
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="BAUL-XXXXXX"
            autoComplete="off"
            spellCheck={false}
            required
            className="mt-1.5 h-12 w-full rounded-[14px] border-[1.5px] border-ink bg-cream px-4 text-[16px] font-bold uppercase tracking-wide text-ink placeholder:font-medium placeholder:normal-case placeholder:text-leather focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-forest"
          />
        </label>
        <button type="submit" disabled={loading} className="btn h-12 bg-forest px-6 text-[15px] text-cream">
          {loading ? 'Buscando…' : 'Ver mis regalos'}
        </button>
      </form>
      <p aria-live="polite" className="mt-3 text-[14px] font-bold text-brick">
        {error}
      </p>
      {saldo && (
        <div aria-live="polite" className="mt-2 rounded-card bg-forest p-5 text-cream md:p-6">
          <p className="text-[13px] font-bold">Baúl {saldo.codigo}</p>
          <p className="display mt-2 text-[44px] text-mustard md:text-[56px]">{formatPrice(saldo.disponible)}</p>
          <p className="text-[14px] font-bold">{saldo.abierto ? `para canjear hasta el ${saldo.vence}` : 'El plazo para canjear ya terminó.'}</p>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-[13px]">
            <div>
              <dt className="font-medium">Sumados</dt>
              <dd className="font-bold">{formatPrice(saldo.sumado)}</dd>
            </div>
            <div>
              <dt className="font-medium">Usados</dt>
              <dd className="font-bold">{formatPrice(saldo.canjeado)}</dd>
            </div>
            <div>
              <dt className="font-medium">Por acreditar</dt>
              <dd className="font-bold">{formatPrice(saldo.pendiente)}</dd>
            </div>
          </dl>
          {saldo.abierto && (
            <ul className="mt-4 grid gap-1.5 text-[14px] font-medium">
              {CANJES.map((c) => {
                const ok = saldo.disponible >= c.costo;
                return (
                  <li key={c.id} className={ok ? '' : 'opacity-60'}>
                    {ok ? '✓' : '·'} {c.titulo}{' '}
                    {ok ? <strong className="text-mustard">¡te alcanza!</strong> : `(te faltan ${formatPrice(c.costo - saldo.disponible)})`}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
