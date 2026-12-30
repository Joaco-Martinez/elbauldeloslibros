import Image from 'next/image';
import { tapaSaga, type Saga } from '@/lib/sagas';

/** Todas las tapas de la saga en abanico, una al lado de la otra (con más de 7, en dos filas). Decorativo: los títulos van en la lista. */
export function TapasSaga({ saga, priority = false }: { saga: Saga; priority?: boolean }) {
  const n = saga.libros.length;
  const filas = n > 7 ? 2 : 1;
  const porFila = Math.ceil(n / filas);
  const medio = (porFila - 1) / 2;
  // Cada tapa pisa a la anterior: con más libros, más finitas.
  const ancho = filas > 1 ? 19 : n > 5 ? 25 : 30;
  const paso = (100 - ancho) / (porFila - 1);
  const giro = filas > 1 ? 1.2 : 2.4;
  return (
    <div
      aria-hidden="true"
      className="relative w-full"
      style={{ aspectRatio: filas > 1 ? '1.7' : n > 5 ? '2.35' : '1.95' }}
    >
      {saga.libros.map((titulo, i) => {
        const col = i % porFila;
        const fila = Math.floor(i / porFila);
        return (
          <div
            key={titulo}
            className="absolute overflow-hidden rounded-[5px] shadow-lg"
            style={{
              width: `${ancho}%`,
              left: `${paso * col}%`,
              top: `${(filas > 1 ? fila * 50 : 4) + Math.abs(col - medio) * (filas > 1 ? 0.8 : 2.2)}%`,
              aspectRatio: '0.65',
              transform: `rotate(${(col - medio) * giro}deg)`,
            }}
          >
            <Image
              src={tapaSaga(saga, i)}
              alt=""
              fill
              priority={priority}
              sizes="(min-width: 768px) 170px, 28vw"
              className="object-cover"
            />
          </div>
        );
      })}
    </div>
  );
}
