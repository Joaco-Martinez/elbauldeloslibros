import { createHmac } from 'node:crypto';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * Instagram API (con inicio de sesión de Instagram): mandar mensajes y validar los avisos.
 * Variables: IG_ACCESS_TOKEN (token de la cuenta del Baúl), IG_APP_SECRET (secreto de la app de Meta),
 * IG_GRAPH_VERSION (opcional, por defecto v23.0).
 */

const graphBase = () => `https://graph.instagram.com/${process.env.IG_GRAPH_VERSION?.trim() || 'v23.0'}`;

export const instagramConfigured = () => Boolean(process.env.IG_ACCESS_TOKEN?.trim() && process.env.IG_APP_SECRET?.trim());

/** Meta firma cada aviso con el secreto de la app (cabecera X-Hub-Signature-256). */
export function validSignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.IG_APP_SECRET?.trim();
  if (!secret || !header?.startsWith('sha256=')) return false;
  const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return safeEqual(expected, header);
}

/** Instagram corta en 1000 caracteres: si la respuesta es más larga, va en varios mensajes. */
function split(text: string, max = 950): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max / 2) cut = rest.lastIndexOf(' ', max);
    if (cut < max / 2) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** Manda el texto y devuelve los ids de los mensajes enviados. */
export async function sendText(recipientId: string, text: string): Promise<string[]> {
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('Falta IG_ACCESS_TOKEN');
  const ids: string[] = [];
  for (const part of split(text)) {
    const res = await fetch(`${graphBase()}/me/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient: { id: recipientId }, message: { text: part } }),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as { message_id?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`Instagram ${res.status}: ${data.error?.message ?? 'sin detalle'}`);
    if (data.message_id) ids.push(data.message_id);
  }
  return ids;
}

/** Usuario de Instagram del cliente (para el mail). Si falla, null. */
export async function getUsername(igsid: string): Promise<string | null> {
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!token) return null;
  try {
    const res = await fetch(`${graphBase()}/${encodeURIComponent(igsid)}?fields=username,name`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { username?: string; name?: string };
    return data.username ? `@${data.username}` : (data.name ?? null);
  } catch {
    return null;
  }
}

export interface Downloaded {
  mime: string;
  /** base64 */
  data: string;
  bytes: number;
}

/** Baja una foto o archivo que mandó el cliente (los links de Instagram vencen). null si falla o pesa más de maxBytes. */
export async function downloadAttachment(url: string, maxBytes = 4 * 1024 * 1024): Promise<Downloaded | null> {
  try {
    const host = new URL(url).hostname;
    // Solo links de Meta (cdn de Instagram / Facebook): nunca bajar de cualquier lado.
    if (!/(^|\.)(cdninstagram\.com|fbcdn\.net|fbsbx\.com|instagram\.com|facebook\.com)$/.test(host)) return null;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > maxBytes) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > maxBytes) return null;
    let mime = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (mime === 'image/jpg') mime = 'image/jpeg';
    // Algunos CDN mandan application/octet-stream: se mira la firma del archivo.
    if (!mime || mime === 'application/octet-stream') mime = sniff(buf) ?? mime;
    return { mime, data: buf.toString('base64'), bytes: buf.length };
  } catch (err) {
    console.error('[instagram] No se pudo bajar un adjunto', err);
    return null;
  }
}

function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.subarray(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  return null;
}
