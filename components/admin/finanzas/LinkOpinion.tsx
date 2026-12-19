'use client';

import { useState } from 'react';
import { linkOpinionVenta } from '@/app/admin/numeros/actions';

/** Botón del libro de ventas: copia el link privado para que el cliente de una venta a mano deje su opinión. */
export function LinkOpinion({ ventaId }: { ventaId: string }) {
  const [estado, setEstado] = useState<'idle' | 'cargando' | 'copiado'>('idle');
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function copiar() {
    setError(null);
    setEstado('cargando');
    const r = await linkOpinionVenta(ventaId).catch(() => ({ error: 'No se pudo crear el link.' }) as { url?: string; error?: string });
    if (!r.url) {
      setError(r.error ?? 'No se pudo crear el link.');
      setEstado('idle');
      return;
    }
    setUrl(r.url);
    try {
      await navigator.clipboard.writeText(r.url);
      setEstado('copiado');
      setTimeout(() => setEstado('idle'), 2500);
    } catch {
      setEstado('idle'); // sin permiso para copiar: queda el link a la vista para copiarlo a mano
    }
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={copiar} disabled={estado === 'cargando'} className="text-[12px] font-bold text-forest underline">
        {estado === 'copiado' ? '¡Link copiado!' : estado === 'cargando' ? 'Creando…' : 'Copiar link de opinión'}
      </button>
      {url && estado !== 'copiado' && (
        <input
          readOnly
          value={url}
          aria-label="Link de opinión"
          onFocus={(e) => e.currentTarget.select()}
          className="mt-1 block w-[220px] rounded-[6px] border border-ink bg-cream px-1.5 py-1 text-[11px]"
        />
      )}
      {error && (
        <p role="alert" className="mt-1 text-[11px] font-bold text-brick">
          {error}
        </p>
      )}
    </div>
  );
}
