'use client';

import { useState } from 'react';

/** A partir de este largo el texto se recorta a 5 líneas y aparece "Leer más". */
const LARGO = 170;

export function ReviewText({ text }: { text: string }) {
  const [abierta, setAbierta] = useState(false);
  const larga = text.length > LARGO;
  return (
    <div className="mt-3">
      <p className={`break-words text-[16px] font-medium leading-[1.5] ${larga && !abierta ? 'line-clamp-5' : ''}`}>“{text}”</p>
      {larga && (
        <button
          type="button"
          onClick={() => setAbierta((v) => !v)}
          aria-expanded={abierta}
          className="focus-ring mt-1 py-1 text-[14px] font-bold text-forest underline underline-offset-4"
        >
          {abierta ? 'Leer menos' : 'Leer más'}
        </button>
      )}
    </div>
  );
}
