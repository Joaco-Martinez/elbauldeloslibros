import { getCategory } from '@/data/books';
import { getBookCover } from '@/lib/bookImage';
import { getAvailableBooks } from '@/lib/stock';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, absoluteUrl } from '@/lib/seo';

/**
 * Feed de productos para Google Merchant Center (aparecer gratis en la pestaña "Shopping" de Google).
 * En Merchant Center → Productos → Fuentes de datos → Agregar → "Recuperación programada" → https://<dominio>/feed.xml
 * Solo libros con stock; se rearma cada hora.
 */
export const revalidate = 3600;

const xml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export async function GET() {
  const books = await getAvailableBooks();
  const items = books
    .map((b) => {
      const cover = getBookCover(b);
      const url = absoluteUrl(`/catalogo/${b.id}`);
      const title = [b.title, b.author && `- ${b.author}`, b.formato && `(${b.formato})`].filter(Boolean).join(' ');
      return `    <item>
      <g:id>${xml(b.id)}</g:id>
      <g:title>${xml(title.slice(0, 150))}</g:title>
      <g:description>${xml(b.sinopsis.slice(0, 5000))}</g:description>
      <g:link>${xml(url)}</g:link>
${cover ? `      <g:image_link>${xml(absoluteUrl(cover.src))}</g:image_link>\n` : ''}      <g:availability>in_stock</g:availability>
      <g:price>${b.price} ARS</g:price>
      <g:condition>new</g:condition>
      <g:brand>${xml(b.author || SITE_NAME)}</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>784</g:google_product_category>
      <g:product_type>${xml(`Libros > ${getCategory(b.category).label}`)}</g:product_type>
${b.grupo ? `      <g:item_group_id>${xml(b.grupo)}</g:item_group_id>\n` : ''}    </item>`;
    })
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${xml(SITE_NAME)}</title>
    <link>${xml(SITE_URL)}</link>
    <description>${xml(SITE_DESCRIPTION)}</description>
${items}
  </channel>
</rss>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
