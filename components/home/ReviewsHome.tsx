import Link from 'next/link';
import { Reveal } from '@/components/ui/Reveal';
import { StarRating } from '@/components/ui/StarRating';
import { Sticker } from '@/components/ui/Sticker';
import { latestBookReviews } from '@/lib/reviews';
import { getAvailableBooks } from '@/lib/stock';
import { ReviewsCarousel } from './ReviewsCarousel';
import { ReviewText } from './ReviewText';

/** Cuántas reseñas pasan como mucho (el resumen cuenta todas). */
const MAX_RESENAS = 30;
/** El promedio general se muestra recién con esta cantidad de reseñas. */
const MIN_PROMEDIO = 3;

/**
 * Reseñas aprobadas de compradores reales, aunque el libro ya esté agotado (ahí va el título sin link).
 * Van en una sola fila que se desliza, así ocupa lo mismo con 3 que con 30. Si no hay ninguna, no muestra nada.
 * Va sobre crema, pegada a "Buenos libros." (también crema: sin onda).
 */
export async function ReviewsHome() {
  const { reviews, total, average } = await latestBookReviews(MAX_RESENAS);
  if (reviews.length === 0) return null;
  const enStock = new Set((await getAvailableBooks()).map((b) => b.id));
  const ancho =
    reviews.length === 1
      ? 'w-full max-w-[560px]'
      : `w-[84%] md:w-[calc((100%-1rem)/2)] ${reviews.length > 2 ? 'lg:w-[calc((100%-2rem)/3)]' : ''}`;
  const resumen =
    average !== null && total >= MIN_PROMEDIO ? (
      <div className="flex items-center gap-3 text-ink">
        <span className="display text-[44px] leading-none text-rust">{String(average).replace('.', ',')}</span>
        <span className="flex flex-col gap-0.5">
          <StarRating value={average} size={20} />
          <span className="text-[14px] font-bold">{total} reseñas de compradores</span>
        </span>
      </div>
    ) : undefined;

  return (
    <section aria-labelledby="opiniones-compradores" className="section-pad relative -mb-px bg-cream !pb-px">
      <div className="container-site">
        <Reveal>
          <div className="relative inline-block">
            <h2 id="opiniones-compradores" className="display t-category text-rust">
              Lo que dicen quienes nos compraron.
            </h2>
            <Sticker variant="flower" size={30} rotate={10} className="-top-7 right-0" delay={0.4} />
          </div>
        </Reveal>
        <Reveal delay={100}>
          <ReviewsCarousel resumen={resumen}>
            {reviews.map((r) => (
              <li
                key={`${r.createdAt}-${r.bookId}`}
                className={`flex shrink-0 snap-start flex-col rounded-card bg-beige p-5 text-ink md:p-6 ${ancho}`}
              >
                <StarRating value={r.rating} size={20} />
                {r.text && <ReviewText text={r.text} />}
                <p className="mt-3 text-[14px] font-bold">
                  {enStock.has(r.bookId) ? (
                    <Link href={`/catalogo/${r.bookId}`} className="focus-ring underline underline-offset-4">
                      {r.title}
                    </Link>
                  ) : (
                    r.title
                  )}
                </p>
                <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-[13px] font-bold">
                  {r.nombre}, {r.ciudad}
                  <span className="rounded-full bg-forest px-2 py-0.5 text-[12px] text-cream">✓ Compra verificada</span>
                </p>
              </li>
            ))}
          </ReviewsCarousel>
        </Reveal>
      </div>
    </section>
  );
}
