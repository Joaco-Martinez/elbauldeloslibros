import { after, NextResponse } from 'next/server';
import { agentReply } from '@/lib/instagram/agent';
import { getUsername, instagramConfigured, sendText, validSignature } from '@/lib/instagram/graph';
import {
  appendChat,
  firstNotice,
  firstTime,
  getAccount,
  getCachedUsername,
  getChat,
  getResumedAt,
  getLatest,
  getPending,
  isAgentOff,
  isOwn,
  isPaused,
  markNeedsPerson,
  markOwn,
  pause,
  setLatest,
  setPending,
  setAccount,
  setUsername,
  touchChat,
  type Attachment,
} from '@/lib/instagram/store';
import { notifyShop } from '@/lib/notify';
import { pushAdmin } from '@/lib/push';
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

const pauseHours = () => Number(process.env.IG_PAUSA_HORAS) || 12;

interface MessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    is_unsupported?: boolean;
    attachments?: { type?: string; payload?: { url?: string } }[];
    reply_to?: { story?: { url?: string } };
  };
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
  });
  return NextResponse.json({ ok: true });
}

const KIND: Record<string, string> = { image: 'una foto', file: 'un archivo', video: 'un video', audio: 'un audio', share: 'una publicación' };

function describe(msg: NonNullable<MessagingEvent['message']>): { text: string; attachments: Attachment[] } | null {
  const parts: string[] = [];
  if (msg.reply_to?.story) parts.push('[El cliente responde a una historia de Instagram de la librería]');
  const attachments: Attachment[] = [];
  for (const a of msg.attachments ?? []) {
    const type = a.type ?? 'archivo';
    // Fotos y archivos se le muestran al agente (pueden ser un libro o un comprobante).
    if ((type === 'image' || type === 'file') && a.payload?.url) attachments.push({ type, url: a.payload.url });
    parts.push(`[Mandó ${KIND[type] ?? `un ${type}`}]`);
  }
  if (msg.text?.trim()) parts.push(msg.text.trim());
  return parts.length ? { text: parts.join('\n'), attachments } : null;
}

async function usernameOf(customer: string): Promise<string | null> {
  const cached = await getCachedUsername(customer);
  if (cached) return cached;
  const fresh = await getUsername(customer);
  if (fresh) await setUsername(customer, fresh);
  return fresh;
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
    if (pending && msg.text?.trim() && pending.includes(msg.text.trim())) return; // eco del agente
    // Lo mandaste vos a mano: el agente se calla en ese chat.
    await pause(customer, pauseHours(), 'respuesta manual');
    if (msg.text?.trim()) await appendChat(customer, { role: 'assistant', text: msg.text.trim(), at: Date.now() });
    return;
  }

  const customer = event.sender?.id;
  if (!customer || customer === account) return;
  // La cuenta del Baúl: hace falta para contestar con Unified login. Se recuerda para el panel.
  // Se guarda aparte el id de los avisos: no pisa el de "Conectar la cuenta" (en Unified login pueden diferir).
  const saved = await getAccount();
  if (account && saved?.webhookId !== account) await setAccount({ ...(saved ?? {}), webhookId: account });
  if (!(await firstTime(mid))) return;

  const incoming = describe(msg);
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

  const who = await usernameOf(customer);
  const reply = await agentReply(await getChat(customer), { chatId: customer, username: who, origin, resumedAt: await getResumedAt(customer) });
  await setPending(customer, reply.respuesta);
  console.info(`[instagram] Respuesta lista (${reply.mensajes.length} mensaje/s, ${reply.respuesta.length} caracteres, ${reply.pedidos.length} pedido/s nuevo/s)`);
  const acc = await getAccount();
  // Un globo por mensaje, con una pausa corta entre uno y otro (como cuando escribe una persona).
  const sent: string[] = [];
  let usedId: string | null = null;
  for (const [i, texto] of reply.mensajes.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1200));
    const res = await sendText(customer, texto, [usedId, acc?.sendId, acc?.id, account, acc?.webhookId]);
    sent.push(...res.ids);
    usedId = res.usedId ?? usedId;
  }
  if (usedId && acc?.sendId !== usedId) await setAccount({ ...((await getAccount()) ?? {}), sendId: usedId });
  await Promise.all(sent.map(markOwn));
  const chat = await appendChat(customer, { role: 'assistant', text: reply.respuesta, at: Date.now() });

  if (reply.aviso === 'libro_sin_stock') {
    // Piden un libro que no hay: aviso al equipo, pero el agente sigue atendiendo el chat (sin pausa).
    if (!(await firstNotice(customer, reply.aviso))) return;
    const name = who ?? `cliente ${customer}`;
    const libros = reply.libros.length ? reply.libros.join(', ') : 'un libro que no está en stock';
    await Promise.all([
      notifyShop(
        `Instagram: ${name} busca ${libros} (sin stock)`,
        [
          `${name} pidió ${libros} y hoy no está en stock. El agente le ofreció otros y sigue atendiendo el chat.`,
          reply.resumen ? `Resumen: ${reply.resumen}` : '',
          'Si lo podés conseguir, escribile desde Instagram: https://www.instagram.com/direct/inbox/',
        ]
          .filter(Boolean)
          .join('\n'),
      ),
      pushAdmin({
        title: `📚 Piden un libro sin stock`,
        body: `${name}: ${libros}`,
        url: '/admin/instagram',
        tag: `ig-stock-${customer}`,
      }),
    ]);
    return;
  }
  if (reply.aviso !== 'necesita_persona') return;
  await Promise.all([
    pause(customer, pauseHours(), 'pidió una persona'),
    markNeedsPerson(customer, { resumen: reply.resumen, libros: reply.libros }),
  ]);
  if (!(await firstNotice(customer, reply.aviso))) return;

  const name = who ?? `cliente ${customer}`;
  const lines = [
    `${name} necesita una persona. El agente le dijo que le escribís vos y no le va a contestar más en ese chat por ${pauseHours()} horas.`,
    '',
    reply.resumen ? `Resumen: ${reply.resumen}` : '',
    reply.libros.length ? `Libros: ${reply.libros.join(', ')}` : '',
    '',
    'Últimos mensajes:',
    ...chat.slice(-8).map((t) => `${t.role === 'user' ? 'Cliente' : 'Baúl'}: ${t.text}`),
    '',
    'Respondé desde Instagram: https://www.instagram.com/direct/inbox/',
    `Cuando lo atiendas, marcalo en el panel ("Ya lo atendí"): ${origin}/admin/instagram#te-necesitan`,
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '');
  await Promise.all([
    notifyShop(`Instagram: ${name} necesita que le respondas vos`, lines.join('\n')),
    pushAdmin({
      title: `💬 ${name} necesita que le respondas`,
      body: reply.resumen || 'Un cliente de Instagram pidió hablar con una persona.',
      url: '/admin/instagram#te-necesitan',
      tag: `ig-${customer}`,
    }),
  ]);
}
