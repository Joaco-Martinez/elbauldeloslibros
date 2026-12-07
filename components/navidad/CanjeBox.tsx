'use client';

import { useState } from 'react';
import { CANJES, type CanjeId } from '@/lib/navidad';
import { formatPrice } from '@/lib/formatPrice';

export interface CanjeElegido {
  id: CanjeId;
  codigo: string;
}

interface CanjeBoxProps {
  value: CanjeElegido | null;
  onChange: (canje: CanjeElegido | null) => void;
  /** Cuánto descontaría cada canje en este pedido (0 = no aplica, ej. envío gratis sin envío). */
  descuentoDe: (id: CanjeId) => number;
}

/**
 * Checkout: "¿Tenés regalos?". Con el código se consulta el baúl y se elige un regalo.
 * El servidor vuelve a controlar el saldo al confirmar el pedido.
 */
export function CanjeBox({ value, onChange, descuentoDe }: CanjeBoxProps) {
  const [codigo, setCodigo] = useState('');
  const [disponible, setDisponible] = useState<number | null>(null);
  const [codigoOk, setCodigoOk] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function consultar() {
    if (!codigo.trim()) return;
    setLoading(true);
    setError('');
    onChange(null);
    try {
      const res = await fetch('/api/regalos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDisponible(null);
        setError(data.error ?? 'No pudimos consultar tus regalos.');
      } else if (!data.abierto) {
        setDisponible(null);
        setError(`El plazo para canjear terminó el ${data.vence}.`);
      } else {
        setDisponible(data.disponible);
        setCodigoOk(data.codigo);
      }
    } catch {
      setError('No pudimos consultar tus regalos. Probá de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-card border-2 border-dashed border-forest/40 p-4 md:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex-1 text-[13px] font-bold">
          Código de regalos (te llegó por mail)
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            onKeyDown={(e) => {
              // Enter acá consulta el código en vez de mandar el pedido.
              if (e.key === 'Enter') {
                e.preventDefault();
                consultar();
              }
            }}
            placeholder="BAUL-XXXXXX"
            autoComplete="off"
            spellCheck={false}
            className="mt-1.5 h-12 w-full rounded-[14px] border-[1.5px] border-ink bg-cream px-4 text-[15px] font-bold uppercase tracking-wide text-ink placeholder:font-medium placeholder:normal-case placeholder:text-leather focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-forest"
          />
        </label>
        <button type="button" onClick={consultar} disabled={loading} className="btn h-12 bg-forest px-5 text-[14px] text-cream">
          {loading ? 'Buscando…' : 'Ver mis regalos'}
        </button>
      </div>
      <p aria-live="polite" className="mt-2 text-[13px] font-bold text-brick">
        {error}
      </p>

      {disponible !== null && (
        <div aria-live="polite">
          <p className="text-[14px] font-bold">
            Tenés <span className="text-brick">{formatPrice(disponible)}</span> en regalos. Elegí uno:
          </p>
          <div className="mt-3 grid gap-2">
            {CANJES.map((c) => {
              const desc = descuentoDe(c.id);
              const alcanza = disponible >= c.costo;
              const disabled = !alcanza || desc <= 0;
              const checked = value?.id === c.id;
              return (
                <label
                  key={c.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-[14px] border-2 p-3 text-[14px] ${
                    checked ? 'border-forest bg-forest text-cream' : 'border-beige'
                  } ${disabled ? 'cursor-not-allowed opacity-55' : ''}`}
                >
                  <input
                    type="radio"
                    name="canje"
                    className="mt-1 accent-[var(--color-mustard)]"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onChange({ id: c.id, codigo: codigoOk })}
                  />
                  <span className="flex-1">
                    <span className="block font-bold">
                      {c.titulo} {desc > 0 && <span className={checked ? 'text-mustard' : 'text-brick'}>(−{formatPrice(desc)})</span>}
                    </span>
                    <span className="block text-[12px] font-medium">
                      Usa {formatPrice(c.costo)} de tus regalos
                      {!alcanza
                        ? ` · te faltan ${formatPrice(c.costo - disponible)}`
                        : desc <= 0
                          ? c.id === 'envio'
                            ? ' · este pedido no tiene costo de envío'
                            : ' · no aplica a este pedido'
                          : ''}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {value && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="focus-ring mt-2 rounded-sm text-[13px] font-bold underline underline-offset-2"
            >
              No usar regalos en esta compra
            </button>
          )}
        </div>
      )}
    </div>
  );
}
