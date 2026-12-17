import { after, NextResponse } from 'next/server';
import { agentReply } from '@/lib/instagram/agent';
import { getUsername, instagramConfigured, sendText, validSignature } from '@/lib/instagram/graph';
import {
  appendChat,
  firstNotice,
  firstTime,
  getChat,
  getLatest,
  getPending,
  isOwn,
  isPaused,
  markOwn,
  pause,
  setLatest,
  setPending,
} from '@/lib/instagram/store';
import { notifyShop } from '@/lib/notify';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * Agente de Instagram: Meta avisa acá cada mensaje que llega a la cuenta del Baúl.
 * - Contesta con Claude (lib/instagram/agent.ts), con los precios y el stock de la web.
 * - Si el cliente quiere comprar o necesita una persona, manda un mail al negocio.
 * - Si respondés vos a mano en un chat, el agente se calla en ese chat por IG_PAUSA_HORAS (12 h por defecto).
 * - IG_AGENTE_APAGADO=1 lo apaga del todo (los mensajes se siguen guardando, pero no responde).
 * Configuración paso a paso: INSTRUCTIVO-AGENTE-INSTAGRAM.md
 */

export const maxDuration = 60;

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
    attachments?: { type?: string }[];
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
    return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'Firma inválida' }, { status: 401 });
  }
  let body: { object?: string; entry?: { id?: string; messaging?: MessagingEvent[] }[] };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  if (body.object !== 'instagram') return NextResponse.json({ ok: true });

  const events = (body.entry ?? []).flatMap((e) => (e.messaging ?? []).map((m) => ({ account: e.id, event: m })));
  // Meta quiere un 200 rápido: el trabajo sigue después de responder.
  after(async () => {
    for (const { account, event } of events) {
      try {
        await handle(account, event);
      } catch (err) {
        console.error('[instagram] Error procesando un mensaje', err);
      }
    }
  });
  return NextResponse.json({ ok: true });
}

function describe(msg: NonNullable<MessagingEvent['message']>): string | null {
  const parts: string[] = [];
  if (msg.reply_to?.story) parts.push('[El cliente responde a una historia de Instagram de la librería]');
  if (msg.text?.trim()) parts.push(msg.text.trim());
  const kinds = (msg.attachments ?? []).map((a) => a.type ?? 'archivo');
  if (kinds.length) parts.push(`[Mandó ${kinds.join(', ')} que no podés ver: pedile que lo escriba]`);
  return parts.length ? parts.join('\n') : null;
}

async function handle(account: string | undefined, event: MessagingEvent) {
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
  if (!(await firstTime(mid))) return;

  const text = describe(msg);
  if (!text) return;
  await appendChat(customer, { role: 'user', text, at: Date.now() });
  await setLatest(customer, mid);

  if (process.env.IG_AGENTE_APAGADO === '1' || !instagramConfigured() || !process.env.ANTHROPIC_API_KEY?.trim()) return;
  if (await isPaused(customer)) return;

  await new Promise((r) => setTimeout(r, DEBOUNCE_MS));
  if ((await getLatest(customer)) !== mid) return; // llegó otro mensaje: contesta ese
  if (await isPaused(customer)) return;

  const reply = await agentReply(await getChat(customer));
  await setPending(customer, reply.respuesta);
  const sent = await sendText(customer, reply.respuesta);
  await Promise.all(sent.map(markOwn));
  const chat = await appendChat(customer, { role: 'assistant', text: reply.respuesta, at: Date.now() });

  if (reply.aviso === 'ninguno') return;
  if (reply.aviso === 'necesita_persona') await pause(customer, pauseHours(), 'pidió una persona');
  if (!(await firstNotice(customer, reply.aviso))) return;

  const who = (await getUsername(customer)) ?? `cliente ${customer}`;
  const subject =
    reply.aviso === 'listo_para_comprar'
      ? `Instagram: ${who} está listo para comprar`
      : `Instagram: ${who} necesita que le respondas vos`;
  const lines = [
    reply.aviso === 'listo_para_comprar'
      ? `${who} quiere comprar. El agente le pasó el link para hacer el pedido en la web.`
      : `${who} necesita una persona. El agente le dijo que le escribís vos y no le va a contestar más en ese chat por ${pauseHours()} horas.`,
    '',
    reply.resumen ? `Resumen: ${reply.resumen}` : '',
    reply.libros.length ? `Libros: ${reply.libros.join(', ')}` : '',
    '',
    'Últimos mensajes:',
    ...chat.slice(-8).map((t) => `${t.role === 'user' ? 'Cliente' : 'Baúl'}: ${t.text}`),
    '',
    'Respondé desde Instagram: https://www.instagram.com/direct/inbox/',
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '');
  await notifyShop(subject, lines.join('\n'));
}
