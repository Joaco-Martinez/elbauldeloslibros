'use client';

import { useState } from 'react';
import { finInput } from '@/components/admin/finanzas/ui';

export interface LibroOpcion {
  id: string;
  title: string;
  /** Precio sugerido: el de transferencia (ventas) o el costo (compras). */
  sugerido: number;
}

interface Linea {
  key: number;
  id: string;
  qty: string;
  price: string;
}

const pesos = (n: number) => `$ ${Math.round(n).toLocaleString('es-AR')}`;

/** Lista de libros con cantidad y precio. Se manda al servidor como JSON en el campo "lineas". */
export function LineasEditor({ libros, precioLabel }: { libros: LibroOpcion[]; precioLabel: string }) {
  const [lineas, setLineas] = useState<Linea[]>([{ key: 0, id: '', qty: '1', price: '' }]);
  const update = (key: number, patch: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const json = JSON.stringify(
    lineas.filter((l) => l.id).map((l) => ({ id: l.id, qty: Number(l.qty), price: Number(l.price.replace(/[$\s.]/g, '')) })),
  );
  const total = lineas.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price.replace(/[$\s.]/g, '')) || 0), 0);

  return (
    <div className="col-span-full">
      <input type="hidden" name="lineas" value={json} />
      <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide">Libros</p>
      <ul className="space-y-2">
        {lineas.map((l, i) => (
          <li key={l.key} className="grid grid-cols-[1fr_72px_110px_36px] items-center gap-2">
            <select
              aria-label={`Libro ${i + 1}`}
              className={finInput}
              value={l.id}
              onChange={(e) => {
                const libro = libros.find((b) => b.id === e.target.value);
                update(l.key, { id: e.target.value, price: libro ? String(libro.sugerido) : '' });
              }}
            >
              <option value="">Elegí un libro…</option>
              {libros.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
            <input
              aria-label={`Cantidad del libro ${i + 1}`}
              className={finInput}
              type="number"
              min={1}
              inputMode="numeric"
              value={l.qty}
              onChange={(e) => update(l.key, { qty: e.target.value })}
            />
            <input
              aria-label={`${precioLabel} del libro ${i + 1}`}
              className={finInput}
              inputMode="numeric"
              placeholder={precioLabel}
              value={l.price}
              onChange={(e) => update(l.key, { price: e.target.value })}
            />
            <button
              type="button"
              aria-label={`Sacar el libro ${i + 1}`}
              disabled={lineas.length === 1}
              onClick={() => setLineas((ls) => ls.filter((x) => x.key !== l.key))}
              className="btn h-9 w-9 border-[1.5px] border-ink text-[16px] disabled:opacity-30"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between text-[13px] font-bold">
        <button
          type="button"
          onClick={() => setLineas((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, id: '', qty: '1', price: '' }])}
          className="underline underline-offset-2"
        >
          + Otro libro
        </button>
        <span>
          {precioLabel === 'Costo c/u' ? 'Total libros' : 'Subtotal libros'}: {pesos(total)}
        </span>
      </div>
    </div>
  );
}
