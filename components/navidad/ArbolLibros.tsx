import Link from 'next/link';
import type { CSSProperties } from 'react';
import { books, getBook, oneCardPerTitle, type Book } from '@/data/books';
import { formatPrice } from '@/lib/formatPrice';
import { getStockMap, isAvailable } from '@/lib/stock';
import { BookImage } from '@/components/ui/BookImage';
import { Sticker } from '@/components/ui/Sticker';

/**
 * Libros del arbolito de Navidad del inicio, de arriba hacia abajo (filas de 1, 2, 3 y 4).
 * Para cambiarlos, cambiá los ids. Si alguno se queda sin stock, su lugar lo ocupa otro libro disponible.
 */
const ARBOL_IDS = [
  'alas-de-sangre',
  'cuando-no-queden-mas-estrellas-que-contar',
  'donde-habitan-las-sirenas',
  'la-felicidad',
  'el-color-de-las-cosas-invisibles',
  'habitos-atomicos',
  'el-alquimista',
  'padre-rico-padre-pobre',
  'la-paciente-silenciosa',
  'el-poder-del-ahora',
];

const FILAS = [1, 2, 3, 4];
/** Centro vertical de cada fila, en % del alto del árbol. */
const FILA_Y = [21, 40, 59, 78];
const GIROS = [-3, -4, 3, 2, -3, 4, -4, 3, -2, 4];

/** Un piso del pino: triángulo con el borde de abajo en ondas, como pintado a mano. */
function piso(apex: number, base: number, hw: number) {
  const ondas = Math.round(hw / 22);
  let d = `M200 ${apex} L${200 + hw} ${base}`;
  for (let i = 0; i < ondas; i++) {
    const x1 = 200 + hw - ((i + 1) * 2 * hw) / ondas;
    const xm = (200 + hw - (i * 2 * hw) / ondas + x1) / 2;
    d += ` Q${xm.toFixed(1)} ${base + 14} ${x1.toFixed(1)} ${base}`;
  }
  return `${d} Z`;
}

const PISOS: [number, number, number][] = [
  [30, 175, 92],
  [105, 285, 140],
  [195, 385, 172],
  [285, 462, 196],
];

const MOÑOS: [number, number, number][] = [
  [118, 178, -12],
  [292, 176, 10],
  [70, 290, -8],
  [338, 286, 12],
  [32, 390, -10],
  [372, 388, 8],
  [200, 300, 0],
];

const BOLAS: [number, number, string][] = [
  [160, 120, 'var(--color-cream)'],
  [245, 150, 'var(--color-mustard)'],
  [120, 235, 'var(--color-orange)'],
  [285, 245, 'var(--color-cream)'],
  [90, 345, 'var(--color-mustard)'],
  [320, 350, 'var(--color-orange)'],
  [60, 440, 'var(--color-cream)'],
  [345, 445, 'var(--color-mustard)'],
];

function Moño({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <path d="M0 0 L-6 16 L-1 13 L2 18 Z M0 0 L7 15 L2 13 Z" fill="var(--color-rust)" />
      <ellipse cx="-9" cy="-2" rx="9" ry="6" fill="none" stroke="var(--color-rust)" strokeWidth="4.5" transform="rotate(-18 -9 -2)" />
      <ellipse cx="9" cy="-2" rx="9" ry="6" fill="none" stroke="var(--color-rust)" strokeWidth="4.5" transform="rotate(18 9 -2)" />
      <circle r="4" fill="var(--color-rust)" />
    </g>
  );
}

/** El pino pintado, con moños rojos y bolitas. */
function Pino() {
  return (
    <svg viewBox="0 0 400 500" aria-hidden="true" focusable="false" className="absolute inset-0 h-full w-full overflow-visible">
      <rect x="180" y="455" width="40" height="40" rx="4" fill="var(--color-leather)" />
      {PISOS.map(([a, b, hw], i) => (
        <g key={i}>
          <path d={piso(a, b, hw)} fill="var(--color-moss)" />
          {/* Luz del lado izquierdo, para que no quede plano */}
          <path d={`M200 ${a} L${200 - hw} ${b} Q${200 - hw * 0.6} ${b + 10} ${200 - hw * 0.25} ${b} Z`} fill="var(--color-leaf)" opacity="0.55" />
          {/* Ramitas */}
          {Array.from({ length: 5 }, (_, k) => {
            const t = (k + 1) / 6;
            const y = a + (b - a) * t;
            const w = hw * t;
            return (
              <path
                key={k}
                d={`M${200 - w * 0.7} ${y} q${w * 0.25} 6 ${w * 0.5} 0 M${200 + w * 0.2} ${y + 4} q${w * 0.25} 6 ${w * 0.5} 0`}
                fill="none"
                stroke="var(--color-forest)"
                strokeOpacity="0.45"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            );
          })}
        </g>
      ))}
      {BOLAS.map(([x, y, c], i) => (
        <circle key={i} cx={x} cy={y} r="7" fill={c} className="guirnalda-bulb" style={{ animationDelay: `${i * 0.6}s` }} />
      ))}
      {MOÑOS.map(([x, y, r], i) => (
        <Moño key={i} x={x} y={y} r={r} />
      ))}
    </svg>
  );
}

/**
 * Hero de Navidad: un arbolito armado con libros reales (filas de 1, 2, 3 y 4).
 * Cada libro es un link a su página.
 */
export async function ArbolLibros() {
  const stock = await getStockMap();
  const disponible = (b: Book | undefined): b is Book => Boolean(b && isAvailable(stock[b.id]));
  const elegidos = ARBOL_IDS.map(getBook).filter(disponible);
  // Si faltan por stock, completa con otros libros disponibles (una tapa por título).
  const resto = oneCardPerTitle(books).filter((b) => disponible(b) && !elegidos.some((e) => e.id === b.id));
  const lista = [...elegidos, ...resto].slice(0, 10);

  let i = 0;
  const filas = FILAS.map((n) => lista.slice(i, (i += n))).filter((f) => f.length);

  return (
    <div className="flex flex-col items-center">
      <div className="relative aspect-[4/5] w-[300px] md:w-[350px] lg:w-[440px]">
        <Pino />
        <Sticker variant="star" size={58} rotate={-8} className="left-[calc(50%-29px)] -top-[6%]" />
        {filas.map((fila, f) => (
          <div
            key={f}
            className="absolute inset-x-0 flex -translate-y-1/2 items-center justify-center gap-[3.5%]"
            style={{ top: `${FILA_Y[f]}%`, zIndex: 10 + f }}
          >
            {fila.map((book) => {
              const n = lista.indexOf(book);
              return (
                <Link
                  key={book.id}
                  href={`/catalogo/${book.id}`}
                  className="focus-ring group relative block w-[17%] rounded-[3px] transition-transform duration-300 hover:z-30 hover:-translate-y-2 hover:scale-[1.08]"
                  style={{ '--ring': 'var(--color-cream)', rotate: `${GIROS[n % GIROS.length]}deg` } as CSSProperties}
                  aria-label={`Ver ${book.title}${book.author ? `, de ${book.author}` : ''}, ${formatPrice(book.price)}`}
                >
                  <BookImage
                    book={book}
                    priority={n < 3}
                    sizes="(min-width: 1024px) 90px, 70px"
                    className="relative w-full shadow-[0_6px_10px_rgb(0_0_0/0.35)]"
                  />
                </Link>
              );
            })}
          </div>
        ))}
        {/* Regalos al pie del árbol */}
        <Sticker variant="gift" size={52} rotate={-10} className="-left-3 bottom-[1%] lg:left-[2%]" delay={1.2} />
        <Sticker variant="gift" size={42} rotate={8} className="-right-2 bottom-[2%] lg:right-[3%]" delay={2.4} />
      </div>
      <p aria-hidden="true" className="mt-3 text-[12px] font-bold text-mustard md:text-[13px]">
        Tocá un libro para verlo
      </p>
    </div>
  );
}
