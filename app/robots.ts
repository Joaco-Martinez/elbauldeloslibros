import type { MetadataRoute } from 'next';
import { IS_INDEXABLE, absoluteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  // Vista previa de Vercel: que Google no la indexe (sería contenido duplicado del sitio real).
  if (!IS_INDEXABLE) return { rules: { userAgent: '*', disallow: '/' } };

  return {
    rules: {
      userAgent: '*',
      // Las tapas subidas desde el panel se sirven por /api/tapas: tienen que poder verse en Google Imágenes y Shopping.
      allow: ['/', '/api/tapas/'],
      // Panel, API, páginas privadas de cada compra y la de mantenimiento: no tienen que aparecer en Google.
      disallow: ['/admin', '/api/', '/checkout', '/pedido/', '/mantenimiento'],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
