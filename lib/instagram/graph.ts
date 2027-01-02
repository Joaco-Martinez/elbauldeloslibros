import { createHmac } from 'node:crypto';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * Conexión con Meta: mandar mensajes, validar los avisos y suscribir la cuenta del Baúl.
 *
 * Dos sistemas de Meta (variable IG_LOGIN):
 * - "unified" (por defecto, el de las apps nuevas: "API setup with Unified login"): graph.facebook.com,
 *   token de usuario del sistema del portfolio y el App Secret de Configuración → Básica.
 * - "instagram" (apps viejas: "API setup with Instagram login"): graph.instagram.com, token de usuario
 *   de Instagram (vence a los 60 días) y el secreto de la app de Instagram.
 * Variables: IG_ACCESS_TOKEN, IG_APP_SECRET, IG_LOGIN (opcional), IG_ACCOUNT_ID (opcional: si falta, se toma
 * del primer aviso de Meta o del botón "Conectar la cuenta" del panel), IG_GRAPH_VERSION (opcional, v27.0).
 */

export type LoginMode = 'unified' | 'instagram';

export const loginMode = (): LoginMode => (process.env.IG_LOGIN?.trim().toLowerCase() === 'instagram' ? 'instagram' : 'unified');

const graphBase = () =>
  `https://graph.${loginMode() === 'instagram' ? 'instagram' : 'facebook'}.com/${process.env.IG_GRAPH_VERSION?.trim() || 'v27.0'}`;

const token = () => process.env.IG_ACCESS_TOKEN?.trim() || '';

export const instagramConfigured = () => Boolean(token() && process.env.IG_APP_SECRET?.trim());

/** Meta firma cada aviso con el secreto de la app (cabecera X-Hub-Signature-256). */
export function validSignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.IG_APP_SECRET?.trim();
  if (!secret || !header?.startsWith('sha256=')) return false;
  const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return safeEqual(expected, header);
}

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

/** Instagram corta en 1000 bytes (un emoji o una letra en negrita ocupan 4): si la respuesta es más larga, va en varios mensajes. */
export function split(text: string, maxBytes = 950): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (bytes(rest) > maxBytes) {
    // Cuántos caracteres entran, sin partir un emoji al medio.
    let max = 0;
    let used = 0;
    for (const c of rest) {
      used += bytes(c);
      if (used > maxBytes) break;
      max += c.length;
    }
    let cut = rest.lastIndexOf('\n\n', max);
    if (cut < max / 2) cut = rest.lastIndexOf('\n', max);
    if (cut < max / 2) cut = rest.lastIndexOf(' ', max);
    if (cut < max / 2) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

type GraphError = { error?: { message?: string; code?: number } };

async function graph<T>(path: string, init?: { method?: 'GET' | 'POST'; json?: unknown; form?: Record<string, string> }): Promise<T> {
  const t = token();
  if (!t) throw new Error('Falta IG_ACCESS_TOKEN');
  const headers: Record<string, string> = { Authorization: `Bearer ${t}` };
  let body: string | undefined;
  if (init?.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  } else if (init?.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(init.form).toString();
  }
  const res = await fetch(`${graphBase()}${path}`, { method: init?.method ?? 'GET', headers, body, cache: 'no-store' });
  const data = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || data.error) throw new Error(`Meta ${res.status}: ${data.error?.message ?? 'sin detalle'}`);
  return data;
}

/**
 * Manda el texto y devuelve los ids de los mensajes enviados y el id de cuenta con el que Meta lo aceptó.
 * `accountIds`: ids posibles de la cuenta del Baúl, en orden de preferencia (el que ya funcionó, el de
 * "Conectar la cuenta", el del aviso de Meta). Con Unified login la documentación de Meta no aclara cuál
 * usar: se prueba en orden y se registra el que anduvo.
 */
export async function sendText(
  recipientId: string,
  text: string,
  accountIds: (string | null | undefined)[] = [],
): Promise<{ ids: string[]; usedId: string | null }> {
  const candidates = [...new Set([...accountIds, process.env.IG_ACCOUNT_ID?.trim()].filter((x): x is string => Boolean(x)))];
  // Instagram login acepta /me; Unified login no (/me es el usuario del sistema).
  if (loginMode() === 'instagram') candidates.push('me');
  if (candidates.length === 0) throw new Error('Falta el id de la cuenta de Instagram: tocá "Conectar la cuenta" en el panel');

  const parts = split(text);
  let lastError: unknown = null;
  for (const account of candidates) {
    const path = `/${account === 'me' ? 'me' : encodeURIComponent(account)}/messages`;
    const ids: string[] = [];
    try {
      for (const part of parts) {
        const data = await graph<{ message_id?: string }>(path, {
          method: 'POST',
          json: { recipient: { id: recipientId }, message: { text: part } },
        });
        if (data.message_id) ids.push(data.message_id);
      }
      console.info(`[instagram] Mensaje enviado (cuenta ${account})`);
      return { ids, usedId: account === 'me' ? null : account };
    } catch (err) {
      // Si ya salió una parte, no se reintenta con otra cuenta (se duplicaría).
      if (ids.length > 0) throw err;
      lastError = err;
      console.warn(`[instagram] Meta no aceptó el envío con la cuenta ${account}:`, err instanceof Error ? err.message : err);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo mandar el mensaje');
}

/** Usuario de Instagram del cliente (para el panel y los avisos). Si Meta no lo da, null: no es grave. */
export async function getUsername(igsid: string): Promise<string | null> {
  if (!token()) return null;
  try {
    const data = await graph<{ username?: string; name?: string }>(`/${encodeURIComponent(igsid)}?fields=username,name`);
    return data.username ? `@${data.username}` : (data.name ?? null);
  } catch {
    return null;
  }
}

/** Cuentas de Instagram a las que llega el token (para el botón "Conectar la cuenta" del panel). */
export async function findAccounts(): Promise<{ id: string; username?: string }[]> {
  if (loginMode() === 'instagram') {
    const me = await graph<{ user_id?: string; id?: string; username?: string }>('/me?fields=user_id,username');
    const id = me.user_id ?? me.id;
    return id ? [{ id, username: me.username }] : [];
  }
  const res = await graph<{ data?: { id: string; username?: string }[] }>('/me/assigned_instagram_accounts?fields=id,username');
  return res.data ?? [];
}

/** Suscribe la cuenta a los avisos de mensajes (sin esto, Meta no avisa los mensajes nuevos). */
export async function subscribeAccount(accountId: string): Promise<void> {
  const path = loginMode() === 'instagram' ? '/me/subscribed_apps' : `/${encodeURIComponent(accountId)}/subscribed_apps`;
  await graph<{ success?: boolean }>(path, { method: 'POST', form: { subscribed_fields: 'messages' } });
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
