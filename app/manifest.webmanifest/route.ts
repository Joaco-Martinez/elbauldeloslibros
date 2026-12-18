import type { MetadataRoute } from 'next';
import { SITE_DESCRIPTION, SITE_NAME } from '@/lib/seo';

/**
 * Manifiesto de la tienda. Es una ruta común (no app/manifest.ts) para que el panel pueda usar el suyo
 * (public/admin.webmanifest, ver app/admin/layout.tsx): el archivo especial de Next se agrega en todas las páginas.
 */
export const dynamic = 'force-static';

export function GET() {
  const manifest: MetadataRoute.Manifest = {
    name: SITE_NAME,
    short_name: 'El Baul',
    description: SITE_DESCRIPTION,
    lang: 'es-AR',
    start_url: '/',
    display: 'standalone',
    background_color: '#F6E7C6',
    theme_color: '#B04028',
    icons: [
      { src: '/icon.svg', type: 'image/svg+xml', sizes: 'any' },
      { src: '/apple-icon', type: 'image/png', sizes: '180x180' },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json' } });
}
