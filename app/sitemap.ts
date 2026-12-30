import type { MetadataRoute } from 'next';
import { booksInCategory, categories } from '@/data/books';
import { getAvailableBooks } from '@/lib/stock';
import { getBookCover } from '@/lib/bookImage';
import { SAGAS, SAGAS_PUBLICADAS } from '@/lib/sagas';
import { absoluteUrl } from '@/lib/seo';

// Se rearma cada hora: un libro que se queda sin stock sale del sitemap (su página da 404).
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const books = await getAvailableBooks();
  const pages: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly' }[] = [
    { path: '/', priority: 1, changeFrequency: 'daily' },
    { path: '/catalogo', priority: 0.9, changeFrequency: 'daily' },
    { path: '/nosotros', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/regalos', priority: 0.6, changeFrequency: 'weekly' },
    { path: '/cambios-y-devoluciones', priority: 0.3, changeFrequency: 'yearly' },
    { path: '/arrepentimiento', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/terminos', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/privacidad', priority: 0.2, changeFrequency: 'yearly' },
  ];
  return [
    ...pages.map((p) => ({ url: absoluteUrl(p.path), changeFrequency: p.changeFrequency, priority: p.priority })),
    ...(SAGAS_PUBLICADAS ? ['/sagas', ...SAGAS.map((s) => `/sagas/${s.id}`)] : []).map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...categories
      .filter((c) => booksInCategory(c.id, books).length > 0)
      .map((c) => ({ url: absoluteUrl(`/catalogo/${c.id}`), changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...books.map((b) => {
      // La tapa va en el sitemap: así aparece en Google Imágenes.
      const cover = getBookCover(b);
      return {
        url: absoluteUrl(`/catalogo/${b.id}`),
        changeFrequency: 'weekly' as const,
        priority: 0.8,
        ...(cover ? { images: [absoluteUrl(cover.src)] } : {}),
      };
    }),
  ];
}
