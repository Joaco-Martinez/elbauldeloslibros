'use client';

import { useState } from 'react';
import { Campo, finInput } from '@/components/admin/finanzas/ui';

/** Campos del gasto: la plataforma aparece solo si es Publicidad. */
export function GastoCampos({
  hoy,
  categorias,
  plataformas,
}: {
  hoy: string;
  categorias: Record<string, string>;
  plataformas: Record<string, string>;
}) {
  const [categoria, setCategoria] = useState('publicidad');
  return (
    <>
      <Campo label="Fecha">
        <input name="fecha" type="date" defaultValue={hoy} className={finInput} required />
      </Campo>
      <Campo label="Categoría">
        <select name="categoria" className={finInput} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          {Object.entries(categorias).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </Campo>
      {categoria === 'publicidad' && (
        <Campo label="Dónde pautaste">
          <select name="plataforma" className={finInput} defaultValue="meta">
            {Object.entries(plataformas).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <Campo label="Monto ($)">
        <input name="monto" className={finInput} inputMode="numeric" placeholder="Ej.: 25000" required />
      </Campo>
      <Campo label="Detalle" className={categoria === 'publicidad' ? '' : 'lg:col-span-2'}>
        <input name="detalle" className={finInput} placeholder={categoria === 'publicidad' ? 'Ej.: campaña historias diciembre' : 'Ej.: Correo, 3 envíos'} />
      </Campo>
    </>
  );
}
