import Image from 'next/image';
import { tapaSaga, type Saga } from '@/lib/sagas';

/** Todas las tapas de la saga en abanico, una al lado de la otra. Decorativo: los títulos van en la lista. */
export function TapasSaga({ saga, priority = false }: { saga: Saga; priority?: boolean }) {
  const n = saga.libros.length;
  const medio = (n - 1) / 2;
  // Cada tapa pisa a la anterior: con más libros, más finitas.
  const ancho = n > 5 ? 25 : 30;
  const paso = (100 - ancho) / (n - 1);
  return (
    <div aria-hidden="true" className="relative w-full" style={{ aspectRatio: n > 5 ? '2.35' : '1.95' }}>
      {saga.libros.map((titulo, i) => (
        <div
          key={titulo}
          className="absolute overflow-hidden rounded-[5px] shadow-lg"
          style={{
            width: `${ancho}%`,
            left: `${paso * i}%`,
            top: `${4 + Math.abs(i - medio) * 2.2}%`,
            aspectRatio: '0.65',
            transform: `rotate(${(i - medio) * 2.4}deg)`,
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
      ))}
    </div>
  );
}
