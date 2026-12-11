# Guía SEO: Google Search Console, Merchant Center y Bing

Todo lo técnico ya está hecho en el código. Esta guía es lo que hay que hacer **a mano, una sola vez**, en las cuentas de Google.

## Lo que ya genera el sitio solo

| Archivo / dato | Dirección | Para qué sirve |
| --- | --- | --- |
| `robots.txt` | `/robots.txt` | Le dice a Google qué rastrear. Bloquea panel, API, checkout, pedidos y mantenimiento. Deja ver las tapas subidas desde el panel (`/api/tapas/`). En las vistas previas de Vercel bloquea todo. |
| Sitemap | `/sitemap.xml` | Lista de todas las páginas públicas, géneros y libros con stock, **con la foto de la tapa** (Google Imágenes). Se actualiza solo cada hora. |
| Feed de productos | `/feed.xml` | Para Google Merchant Center: los libros aparecen gratis en la pestaña **Shopping** de Google. |
| Metadatos | todas las páginas | Título, descripción, canónica, Open Graph (WhatsApp, Instagram, Facebook), Twitter. |
| Datos estructurados | inicio, catálogo, géneros, libros | Tienda (logo, redes, WhatsApp), sitio (nombre de marca), migas de pan, lista de libros y ficha de producto con **precio, stock, envío por provincia, devoluciones y estrellas de las opiniones**. |
| Verificación | `<meta>` en el `<head>` | Google (`GOOGLE_SITE_VERIFICATION`) y Bing (`BING_SITE_VERIFICATION`). |
| Página 404 | cualquier link roto | Manda al visitante al catálogo en vez de perderlo. |

## 1. Google Search Console (lo más importante)

1. Entrá a <https://search.google.com/search-console> con la cuenta de Google del negocio.
2. **Agregar propiedad**. Hay dos opciones:
   - **Dominio** (recomendada: cubre con y sin `www`, `http` y `https`): te da un registro **TXT** para cargar en el DNS donde compraste el dominio (NIC Argentina / el proveedor de DNS). Pegalo, esperá unos minutos y tocá **Verificar**. Con esto no hace falta nada más en el código.
   - **Prefijo de URL** (`https://www.elbauldeloslibros.com.ar`): elegí el método **Etiqueta HTML**. Te da algo así:
     `<meta name="google-site-verification" content="AbCdEf123..." />`
     Copiá **solo** lo que está entre las comillas de `content` (`AbCdEf123...`) y cargalo en Vercel → *Settings → Environment Variables* como `GOOGLE_SITE_VERIFICATION`. Hacé **Redeploy** y después tocá **Verificar** en Search Console.
3. Ya verificado, en el menú de la izquierda → **Sitemaps** → escribí `sitemap.xml` → **Enviar**.
4. **Inspección de URLs** → pegá la URL del inicio → **Solicitar indexación**. Repetí con `/catalogo` y los 3–5 libros más importantes (Google limita unas 10 por día).
5. En 3–7 días revisá **Páginas** (cuántas se indexaron) y **Mejoras → Fragmentos de productos / Fichas de comerciante** (que no haya errores en los datos de producto).

## 2. Google Merchant Center (aparecer gratis en Shopping)

1. Entrá a <https://merchants.google.com> y creá la cuenta del negocio (país: Argentina, moneda: ARS).
2. Verificá y reclamá el sitio web (si ya está verificado en Search Console con la misma cuenta, es un clic).
3. **Envío**: cargá las tarifas de Correo Argentino (desde $ 7.500 a sucursal; ver `lib/shipping.ts`).
4. **Productos → Fuentes de datos → Agregar fuente → Recuperación programada (archivo)** → URL: `https://www.elbauldeloslibros.com.ar/feed.xml`, frecuencia **diaria**.
5. Activá **Fichas gratuitas** (Free listings) en *Crecimiento → Administrar programas*.

## 3. Bing Webmaster Tools (opcional, 5 minutos)

Bing también alimenta a ChatGPT y otros buscadores con IA.

1. Entrá a <https://www.bing.com/webmasters>. Lo más rápido: **Importar desde Google Search Console** (trae el sitio y el sitemap solo).
2. Si no, elegí la verificación **Etiqueta meta**, copiá el valor de `content` en la variable `BING_SITE_VERIFICATION` de Vercel y hacé Redeploy.

## 4. Google Business Profile (muy recomendado)

Creá el perfil en <https://business.google.com> como negocio **sin local a la calle** (zona de servicio: Argentina), con el link a la web, el WhatsApp y fotos. Es gratis y es lo que más ayuda para búsquedas como "librería online Córdoba".

## Variables en Vercel

| Variable | Obligatoria | Qué poner |
| --- | --- | --- |
| `SITE_URL` | Sí | `https://www.elbauldeloslibros.com.ar` (el dominio final, sin `/` al final). Es la base de canónicas, sitemap y feed. |
| `GOOGLE_SITE_VERIFICATION` | Solo si verificás por etiqueta HTML | El valor de `content="…"`. |
| `BING_SITE_VERIFICATION` | No | El valor de `content="…"` de `msvalidate.01`. |

Además, en Vercel → *Settings → Domains*: dejá **un solo dominio principal** (`www.elbauldeloslibros.com.ar`) y que el otro (sin `www`) **redirija** a ese. Tiene que coincidir con `SITE_URL`.

## Qué hace subir en Google (lo que depende de ustedes)

El código ya está bien armado; desde acá el puesto en Google depende sobre todo de esto:

- **Opiniones**: pedir a cada cliente que deje su opinión (el sitio ya manda el link). Las estrellas salen en los resultados de Google y suben mucho los clics.
- **Sinopsis propias**: escribir la sinopsis de cada libro con palabras propias (no copiadas de otra web). Google penaliza el texto duplicado.
- **Links desde afuera**: el link de la web en la bio de Instagram y TikTok, en el perfil de Google Business, y si algún blog, booktuber o medio local los menciona, que pongan el link.
- **Constancia**: cargar libros nuevos seguido. Un sitio que cambia seguido se rastrea más seguido.
- **Paciencia**: un dominio nuevo tarda entre 1 y 3 meses en posicionarse. Las búsquedas por el nombre de la marca ("el baul de los libros") aparecen primero; las genéricas ("comprar libros online") llevan más tiempo.

## Datos para ajustar en el código si cambian

- `lib/seo.tsx` → `HANDLING_DAYS`: días que tardan en despachar un pedido pagado (hoy 0 a 2).
- `lib/shipping.ts` → `RATES` y `SHIPPING_ETA`: precios y días de envío (se usan en la ficha de producto que lee Google).
- `lib/site.ts` → `LEGAL.email`: si se completa, aparece en los datos de la tienda para Google.
