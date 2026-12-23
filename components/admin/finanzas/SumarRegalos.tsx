'use client';

import { useState, type FormEvent } from 'react';
import { sumarRegalosVenta } from '@/app/admin/numeros/actions';
import { formatPrice } from '@/lib/formatPrice';

type Resultado = Awaited<ReturnType<typeof sumarRegalosVenta>>;

const MAIL_TXT = {
  sent: 'Le mandamos el mail con el código.',
  skipped: 'El mail no está configurado: pasale el código vos.',
  failed: 'No salió el mail: pasale el código vos.',
} as const;

/** Libro de ventas: acredita los regalos de una venta a mano en el baúl del cliente y le manda el código por mail. */
export function SumarRegalos({ ventaId, monto, email }: { ventaId: string; monto: number; email?: string }) {
  const [cargando, setCargando] = useState(false);
  const [r, setR] = useState<Resultado | null>(null);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const mail = String(new FormData(e.currentTarget).get('email') ?? '');
    setCargando(true);
    setR(null);
    setR(await sumarRegalosVenta(ventaId, mail).catch(() => ({ error: 'No se pudo. Probá de nuevo.' })));
    setCargando(false);
  }

  return (
    <details className="mt-2 text-[12px]">
      <summary className="cursor-pointer font-bold text-forest underline">
        {email ? `✓ ${formatPrice(monto)} en regalos` : `Sumarle ${formatPrice(monto)} en regalos`}
      </summary>
      <form onSubmit={enviar} className="mt-2 flex w-[220px] flex-col gap-1.5">
        <input
          name="email"
          type="email"
          required
          defaultValue={email}
          placeholder="Mail del cliente"
          aria-label="Mail del cliente"
          className="h-8 rounded-[6px] border border-ink bg-cream px-1.5"
        />
        <button type="submit" disabled={cargando} className="self-start font-bold text-forest underline">
          {cargando ? 'Enviando…' : email ? 'Reenviar el código' : 'Sumar y mandar el código'}
        </button>
      </form>
      {r?.codigo && (
        <p role="status" className="mt-1 w-[220px] font-medium">
          Código: <strong className="select-all">{r.codigo}</strong>. Tiene {formatPrice(r.disponible ?? 0)} para canjear.{' '}
          {MAIL_TXT[r.mail ?? 'failed']}
        </p>
      )}
      {r?.error && (
        <p role="alert" className="mt-1 w-[220px] font-bold text-brick">
          {r.error}
        </p>
      )}
    </details>
  );
}
