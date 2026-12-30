import type { Metadata } from 'next';
import { Hero } from '@/components/home/Hero';
import { Marquee } from '@/components/home/Marquee';
import { ReviewsHome } from '@/components/home/ReviewsHome';
import { StorySplit } from '@/components/home/StorySplit';
import { FeaturedBooks } from '@/components/home/FeaturedBooks';
import { SocialBand } from '@/components/home/SocialBand';
import { SagasHome } from '@/components/sagas/SagasHome';
import { RegalosHome } from '@/components/navidad/RegalosHome';
import { isNavidad } from '@/lib/navidad';
import { JsonLd, organizationJsonLd, pageSeo, websiteJsonLd } from '@/lib/seo';

// Se rearma cada hora: así cambia solo al empezar el mes y suma las ventas nuevas.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: 'El Baul de los Libros · Librería online con envío a toda Argentina' },
  description:
    'Librería online: libros nuevos de desarrollo personal, finanzas, filosofía, romance y thriller, elegidos uno por uno y enviados a tu casa en cualquier punto de la Argentina.',
  ...pageSeo('/'),
};

export default function HomePage() {
  return (
    <>
      <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
      <SagasHome />
      <Hero />
      <Marquee />
      {/* Los libros del mes van antes de la historia: en celular se ven sin tanto scroll. */}
      <FeaturedBooks next={isNavidad() ? 'forest' : 'cream'} />
      {/* Navidad: el baúl de regalos (desaparece solo cuando termina la promo). */}
      <RegalosHome />
      {/* Reseñas aprobadas de compradores (no aparece si no hay ninguna). */}
      <ReviewsHome />
      <StorySplit />
      <SocialBand />
    </>
  );
}
