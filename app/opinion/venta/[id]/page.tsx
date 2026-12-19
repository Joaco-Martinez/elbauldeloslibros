import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHero } from '@/components/checkout/PageHero';
import { OpinionForm } from '@/components/pedido/OpinionForm';
import { BookImage } from '@/components/ui/BookImage';
import { Button } from '@/components/ui/Button';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { getBook } from '@/data/books';
import { loadCatalog } from '@/lib/catalog';
import { ventasStore } from '@/lib/finanzas/datos';
import { feedbackStore } from '@/lib/reviews';
import { safeEqual } from '@/lib/tokenCompare';

export const metadata: Metadata = { title: 'Contanos cómo te fue', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Opinión de quien compró por Facebook, Instagram, WhatsApp…: se llega con el link que se copia en el libro de ventas. */
export default async function OpinionVentaPage({ params, searchParams }: Props) {
  const { id } = await params;
  const t = (await searchParams).t;
  const token = Array.isArray(t) ? t[0] : t;
  const venta = await ventasStore.get(decodeURIComponent(id).slice(0, 60));
  if (!venta || venta.canal === 'mayorista' || !venta.opinionToken || !token || !safeEqual(token, venta.opinionToken)) notFound();

  const already = Boolean(venta.reviewedAt || (await feedbackStore.get(venta.id)));

  await loadCatalog();
  const books = venta.lineas.flatMap((l) => {
    const book = getBook(l.id);
    return book ? [{ id: l.id, title: l.title, cover: <BookImage book={book} flat sizes="80px" className="w-full" /> }] : [];
  });

  return (
    <>
      <PageHero id="opinion-title" title={already ? '¡Gracias!' : '¿Cómo te fue?'}>
        <p className="font-bold">Tu compra en El Baul de los Libros</p>
      </PageHero>
      <section aria-label="Tu opinión" className="section-pad bg-cream">
        <div className="container-site mx-auto max-w-[720px]">
          {already ? (
            <div className="text-center">
              <p className="lede mx-auto">Ya recibimos tu opinión de esta compra. Gracias por ayudarnos a mejorar.</p>
              <Button href="/catalogo" variant="rust" className="mt-6">
                Ver el catálogo
              </Button>
            </div>
          ) : (
            <>
              <p className="lede mb-10 !max-w-[52ch]">
                Te lleva un minuto. Contanos qué te parecieron los libros y cómo fue comprarnos: con eso hacemos una tienda mejor
                para vos y para los próximos lectores.
              </p>
              <OpinionForm ventaId={venta.id} token={token} books={books} />
            </>
          )}
        </div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />
    </>
  );
}
