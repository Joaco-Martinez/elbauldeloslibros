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
