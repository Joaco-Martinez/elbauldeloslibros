import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import webpush, { type PushSubscription } from 'web-push';
import { upstashConfig, upstashPipeline } from '@/lib/upstash';

/**
 * Notificaciones push al panel (PWA): pedidos nuevos, comprobantes, pagos y chats de Instagram.
 * Cada celular o compu donde se tocó "Activar avisos" en /admin queda suscripto.
 * Variables: VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY (se generan con `npx web-push generate-vapid-keys`),
 * VAPID_SUBJECT opcional (mailto: de contacto; por defecto el de GMAIL_USER / ORDER_EMAIL).
 * Sin las claves no se manda nada (los mails siguen funcionando igual).
 * Suscripciones: Upstash, hash "push:subs" (en la compu: .data/push.json).
 */

export interface PushMessage {
  title: string;
  body: string;
  /** Página del panel que se abre al tocar el aviso. */
  url: string;
  /** Avisos con el mismo tag se reemplazan en vez de apilarse. */
  tag?: string;
}

export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;

function vapid() {
  const publicKey = vapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  const contact = process.env.VAPID_SUBJECT?.trim() || process.env.ORDER_EMAIL?.trim() || process.env.GMAIL_USER?.trim();
  const subject = contact ? (contact.includes(':') ? contact : `mailto:${contact}`) : 'mailto:avisos@example.com';
  return { publicKey, privateKey, subject };
}

export const pushEnabled = () => vapid() !== null;

const idOf = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
const FILE = path.join(process.cwd(), '.data', 'push.json');

async function readFile(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await fs.readFile(FILE, 'utf8')) as Record<string, string>;
  } catch {
    return {};
  }
}

async function writeFile(all: Record<string, string>) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(all, null, 2), 'utf8');
}

export function isSubscription(value: unknown): value is PushSubscription {
  const v = value as PushSubscription | null;
  return (
    !!v &&
    typeof v.endpoint === 'string' &&
    v.endpoint.startsWith('https://') &&
    typeof v.keys?.p256dh === 'string' &&
    typeof v.keys?.auth === 'string'
  );
}

export async function saveSubscription(sub: PushSubscription) {
  const value = JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  const cfg = upstashConfig();
  if (cfg) {
    await upstashPipeline(cfg, [['HSET', 'push:subs', idOf(sub.endpoint), value]]);
    return;
  }
  const all = await readFile();
  all[idOf(sub.endpoint)] = value;
  await writeFile(all);
}

export async function removeSubscription(endpoint: string) {
  const cfg = upstashConfig();
  if (cfg) {
    await upstashPipeline(cfg, [['HDEL', 'push:subs', idOf(endpoint)]]);
    return;
  }
  const all = await readFile();
  delete all[idOf(endpoint)];
  await writeFile(all);
}

async function allSubscriptions(): Promise<PushSubscription[]> {
  const cfg = upstashConfig();
  let values: string[];
  if (cfg) {
    const [raw] = await upstashPipeline(cfg, [['HVALS', 'push:subs']]);
    values = Array.isArray(raw) ? (raw as string[]) : [];
  } else {
    values = Object.values(await readFile());
  }
  return values.flatMap((v) => {
    try {
      const sub = JSON.parse(v) as unknown;
      return isSubscription(sub) ? [sub] : [];
    } catch {
      return [];
    }
  });
}

/** Manda el aviso a todos los dispositivos suscriptos. Nunca tira error: si falla, queda en el log. */
export async function pushAdmin(msg: PushMessage): Promise<void> {
  const keys = vapid();
  if (!keys) return;
  try {
    const subs = await allSubscriptions();
    if (subs.length === 0) return;
    const payload = JSON.stringify(msg);
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(sub, payload, {
            vapidDetails: keys,
            TTL: 24 * 3600,
            urgency: 'high',
          });
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          // 404/410: el navegador dio de baja la suscripción (desinstalaron la app, borraron datos…).
          if (status === 404 || status === 410) await removeSubscription(sub.endpoint).catch(() => undefined);
          else console.error('[push] No se pudo mandar un aviso', status ?? err);
        }
      }),
    );
  } catch (err) {
    console.error('[push] Error mandando avisos', err);
  }
}
