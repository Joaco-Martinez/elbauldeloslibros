import { after, NextResponse } from 'next/server';
import { pauseHours, replyToChat } from '@/lib/instagram/responder';
import { repescar } from '@/lib/instagram/repesca';
import { textoPlano } from '@/lib/instagram/formato';
import { instagramConfigured, validSignature } from '@/lib/instagram/graph';
import {
  appendChat,
  firstTime,
  getAccount,
  getLatest,
  getPending,
  isAgentOff,
  isOwn,
  isPaused,
  pause,
  setLatest,
  setAccount,
  touchChat,
  type Attachment,
} from '@/lib/instagram/store';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * Agente de Instagram: Meta avisa acá cada mensaje que llega a la cuenta del Baúl.
 * - Contesta con Claude (lib/instagram/agent.ts), con los precios y el stock de la web.
 * - Arma pedidos por el chat (quedan cargados en el panel) y guarda los comprobantes que mandan por acá.
 * - Si el cliente necesita una persona, avisa por mail y push, y se calla en ese chat.
 * - Si respondés vos a mano en un chat, el agente se calla en ese chat por IG_PAUSA_HORAS (12 h por defecto).
 * - Se apaga desde el panel (/admin/instagram) o con IG_AGENTE_APAGADO=1 (los mensajes se siguen guardando).
 * Configuración paso a paso: INSTRUCTIVO-AGENTE-INSTAGRAM.md
 */

export const maxDuration = 300;

/** Espera antes de contestar: si el cliente manda varios mensajes seguidos, se responde una sola vez. */
const DEBOUNCE_MS = 6000;


/** Anuncio desde el que escribió (solo viene en el primer mensaje que manda desde el anuncio). */
interface Referral {
  source?: string;
  ads_context_data?: { ad_title?: string; photo_url?: string; video_url?: string };
}

interface MessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    is_unsupported?: boolean;
    attachments?: { type?: string; payload?: { url?: string; title?: string } }[];
    reply_to?: { story?: { url?: string } };
    referral?: Referral;
  };
  referral?: Referral;
}

/** Verificación que hace Meta al configurar el webhook. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = process.env.IG_VERIFY_TOKEN?.trim();
  if (
    url.searchParams.get('hub.mode') === 'subscribe' &&
    token &&
    safeEqual(url.searchParams.get('hub.verify_token') ?? '', token)
  ) {
    console.info('[instagram] Webhook verificado por Meta');
    return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
  }
  console.warn('[instagram] Verificación del webhook rechazada (IG_VERIFY_TOKEN no coincide o falta)');
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get('x-hub-signature-256'))) {
    // Casi siempre: IG_APP_SECRET no es el App Secret de la app que manda los avisos.
    console.warn(
      `[instagram] Aviso de Meta con firma inválida (${request.headers.get('x-hub-signature-256') ? 'revisá IG_APP_SECRET' : 'sin firma'})`,
    );
    return NextResponse.json({ error: 'Firma inválida' }, { status: 401 });
  }
  let body: {
    object?: string;
    entry?: { id?: string; messaging?: MessagingEvent[]; changes?: { field?: string; value?: MessagingEvent }[] }[];
  };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  // Diagnóstico sin datos del cliente: qué tipo de aviso llegó.
  console.info(
    '[instagram] Aviso de Meta',
    JSON.stringify({
      object: body.object,
      entries: (body.entry ?? []).map((e) => ({
        messaging: e.messaging?.length ?? 0,
        changes: (e.changes ?? []).map((c) => c.field),
      })),
    }),
  );
  if (body.object !== 'instagram') return NextResponse.json({ ok: true });

  const origin = process.env.SITE_URL?.trim().replace(/\/$/, '') || new URL(request.url).origin;
  // Instagram Login manda entry[].messaging[]; Unified / Facebook Login pueden mandar entry[].changes[] (field "messages").
  const events = (body.entry ?? []).flatMap((e) => [
    ...(e.messaging ?? []).map((m) => ({ account: e.id, event: m })),
    ...(e.changes ?? [])
      .filter((c) => c.field === 'messages' && c.value && typeof c.value === 'object')
      .map((c) => ({ account: e.id, event: c.value as MessagingEvent })),
  ]);
  // Meta quiere un 200 rápido: el trabajo sigue después de responder.
  after(async () => {
    for (const { account, event } of events) {
      try {
        await handle(account, event, origin);
      } catch (err) {
        console.error('[instagram] Error procesando un mensaje', err);
      }
    }
    // De paso: repesca de los chats que quedaron en silencio (como mucho una revisión cada 10 min).
    await repescar(origin).catch((err) => console.error('[instagram] Falló la revisión de repesca', err));
  });
  return NextResponse.json({ ok: true });
}

const KIND: Record<string, string> = { image: 'una foto', file: 'un archivo', video: 'un video', audio: 'un audio', share: 'una publicación', ig_post: 'una publicación', ig_reel: 'un reel', reel: 'un reel', ig_story: 'una historia', template: 'una tarjeta' };

/** Lo que mandás vos a mano sin texto: fotos, videos, audios y archivos. */
const A_MANO = new Set(['image', 'video', 'audio', 'file']);

/** Publicaciones, reels e historias compartidas en el chat: se le muestran al agente, pero no son un comprobante. */
const COMPARTIDO = new Set(['share', 'ig_post', 'ig_reel', 'reel', 'ig_story']);

function describe(msg: NonNullable<MessagingEvent['message']>, referral?: Referral): { text: string; attachments: Attachment[] } | null {
  const parts: string[] = [];
  if (msg.reply_to?.story) parts.push('[El cliente responde a una historia de Instagram de la librería]');
  const attachments: Attachment[] = [];
  // Si escribió desde un anuncio, el agente ve su título y su imagen: así sabe de qué libro o saga habla.
  const ad = referral?.ads_context_data;
  if (ad || referral?.source === 'ADS') {
    console.info('[instagram] Llegó desde un anuncio', JSON.stringify({ campos: Object.keys(ad ?? {}) }));
    const titulo = ad?.ad_title?.replace(/\s+/g, ' ').trim().slice(0, 400);
    parts.push(`[El cliente escribe desde un anuncio de la librería${titulo ? `, que dice: "${titulo}"` : ''}]`);
    if (ad?.photo_url) attachments.push({ type: 'ad', url: ad.photo_url });
  }
  // La historia que responde: se le muestra al agente para que sepa de qué libro o promo habla.
  if (msg.reply_to?.story?.url) attachments.push({ type: 'story', url: msg.reply_to.story.url });
  for (const a of msg.attachments ?? []) {
    const type = a.type ?? 'archivo';
    // Fotos y archivos se le muestran al agente (pueden ser un libro o un comprobante).
    if ((type === 'image' || type === 'file') && a.payload?.url) attachments.push({ type, url: a.payload.url });
    if (COMPARTIDO.has(type)) {
      // Diagnóstico sin datos del cliente: qué campos manda Meta para lo compartido.
      console.info('[instagram] Compartido', JSON.stringify({ type, campos: Object.keys(a.payload ?? {}) }));
      if (a.payload?.url) attachments.push({ type: 'post', url: a.payload.url });
    }
    // Meta manda el texto de la publicación en "title": alcanza para saber de qué libro habla aunque la imagen no se pueda abrir.
    const titulo = COMPARTIDO.has(type) ? a.payload?.title?.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
    parts.push(`[Mandó ${KIND[type] ?? `un ${type}`}${titulo ? `, que dice: "${titulo}"` : ''}]`);
  }
  if (msg.text?.trim()) parts.push(msg.text.trim());
  return parts.length ? { text: parts.join('\n'), attachments } : null;
}


async function handle(account: string | undefined, event: MessagingEvent, origin: string) {
  const msg = event.message;
  const mid = msg?.mid;
  if (!msg || !mid || msg.is_deleted) return;

  // Mensajes que salen de la cuenta del Baúl.
  if (msg.is_echo) {
    const customer = event.recipient?.id;
    if (!customer || (await isOwn(mid))) return;
    const pending = await getPending(customer);
    if (pending && msg.text?.trim() && textoPlano(pending).includes(textoPlano(msg.text))) return; // eco del agente
    // Carteles que mete Instagram solo (por ejemplo, "¿esta conversación es buena para tu negocio?"): no los mandaste vos,
    // así que no pausan el chat. A veces llegan con un adjunto de otro tipo: sin texto, solo cuenta como tuyo lo que está en A_MANO.
    const tipos = (msg.attachments ?? []).map((a) => a.type ?? 'sin tipo');
    const adjunto = tipos.find((t) => A_MANO.has(t));
    if (!msg.text?.trim() && (msg.is_unsupported || !adjunto)) {
      console.info('[instagram] Cartel de Instagram ignorado', JSON.stringify({ campos: Object.keys(msg), tipos }));
      return;
    }
    // Lo mandaste vos a mano: el agente se calla en ese chat.
    await pause(customer, pauseHours(), msg.text?.trim() ? 'respuesta manual' : `respuesta manual: ${KIND[adjunto ?? ''] ?? adjunto}`);
    if (msg.text?.trim()) await appendChat(customer, { role: 'assistant', text: msg.text.trim(), at: Date.now(), manual: true });
    return;
  }

  const customer = event.sender?.id;
  if (!customer || customer === account) return;
  // La cuenta del Baúl: hace falta para contestar con Unified login. Se recuerda para el panel.
  // Se guarda aparte el id de los avisos: no pisa el de "Conectar la cuenta" (en Unified login pueden diferir).
  const saved = await getAccount();
  if (account && saved?.webhookId !== account) await setAccount({ ...(saved ?? {}), webhookId: account });
  if (!(await firstTime(mid))) return;

  const incoming = describe(msg, msg.referral ?? event.referral);
  if (!incoming) return;
  await appendChat(customer, {
    role: 'user',
    text: incoming.text,
    at: Date.now(),
    ...(incoming.attachments.length ? { attachments: incoming.attachments } : {}),
  });
  await Promise.all([setLatest(customer, mid), touchChat(customer)]);

  if ((await isAgentOff()) || !instagramConfigured() || !process.env.ANTHROPIC_API_KEY?.trim()) {
    console.info('[instagram] Mensaje guardado sin contestar: el agente está apagado o faltan variables');
    return;
  }
  if (await isPaused(customer)) {
    console.info('[instagram] Mensaje guardado sin contestar: el chat está en pausa');
    return;
  }

  await new Promise((r) => setTimeout(r, DEBOUNCE_MS));
  if ((await getLatest(customer)) !== mid) return; // llegó otro mensaje: contesta ese
  if (await isPaused(customer)) return;

  await replyToChat(customer, origin, account, mid);
}
