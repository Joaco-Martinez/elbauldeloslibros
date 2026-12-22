import Link from 'next/link';
import { Reveal } from '@/components/ui/Reveal';
import { StarRating } from '@/components/ui/StarRating';
import { Sticker } from '@/components/ui/Sticker';
import { latestBookReviews } from '@/lib/reviews';
import { getAvailableBooks } from '@/lib/stock';

/**
 * Reseñas aprobadas de compradores reales, aunque el libro ya esté agotado (ahí va el título sin link).
 * Si no hay ninguna, no muestra nada. Va sobre crema, pegada a "Buenos libros." (también crema: sin onda).
 */
export async function ReviewsHome() {
  const reviews = await latestBookReviews();
  if (reviews.length === 0) return null;
  const enStock = new Set((await getAvailableBooks()).map((b) => b.id));
  const cols = reviews.length === 1 ? 'max-w-[560px]' : reviews.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3';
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
          <ul className={`mt-6 grid gap-4 md:mt-8 ${cols}`}>
            {reviews.map((r) => (
              <li key={`${r.createdAt}-${r.bookId}`} className="flex flex-col rounded-card bg-beige p-5 text-ink md:p-6">
                <StarRating value={r.rating} size={20} />
                {r.text && <p className="mt-3 text-[16px] font-medium leading-[1.5]">“{r.text}”</p>}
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
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
