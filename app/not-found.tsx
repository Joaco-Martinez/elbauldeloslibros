import type { Metadata } from 'next';
import { PageHero } from '@/components/checkout/PageHero';
import { Button } from '@/components/ui/Button';

export const metadata: Metadata = {
  title: 'Página no encontrada',
  robots: { index: false, follow: true },
};

/** 404: un libro sin stock o un link viejo. Se lleva al visitante (y a Google) al catálogo en vez de dejarlo en la nada. */
export default function NotFound() {
  return (
    <>
      <PageHero id="no-encontrada-title" title="Esta página no está.">
        Puede que el libro se haya agotado o que el link esté mal escrito. Te dejamos por dónde seguir.
      </PageHero>
      <section aria-label="Por dónde seguir" className="section-pad bg-cream">
        <div className="container-site flex flex-wrap justify-center gap-3">
          <Button href="/catalogo" variant="rust">
            Ver el catálogo
          </Button>
          <Button href="/" variant="outline">
            Ir al inicio
          </Button>
        </div>
      </section>
    </>
  );
}
