import { agentReply } from './agent';
import { conNegrita, sinNegrita } from './formato';
import { getUsername, instagramConfigured, sendText } from './graph';
import {
  appendChat,
  firstNotice,
  getAccount,
  getCachedUsername,
  getChat,
  getLatest,
  getResumedAt,
  isAgentOff,
  isPaused,
  markNeedsPerson,
  markOwn,
  pause,
  setAccount,
  setPending,
  setUsername,
} from './store';
import { notifyShop } from '@/lib/notify';
import { pushAdmin } from '@/lib/push';

/** Arma la respuesta del agente para un chat, la manda por Instagram y avisa al equipo si hace falta. */

export const pauseHours = () => Number(process.env.IG_PAUSA_HORAS) || 12;

async function usernameOf(customer: string): Promise<string | null> {
  const cached = await getCachedUsername(customer);
  if (cached) return cached;
  const fresh = await getUsername(customer);
  if (fresh) await setUsername(customer, fresh);
  return fresh;
}

/** Manda los globos por Instagram (con una pausa corta entre uno y otro, como una persona) y los guarda en el chat. */
async function sendBubbles(customer: string, mensajes: string[], account?: string) {
  const globos = mensajes.map(conNegrita);
  const respuesta = sinNegrita(mensajes.join('\n\n'));
  // Lo que se manda de verdad: con esto se reconoce el eco del agente (si no, parecería una respuesta manual).
  await setPending(customer, globos.join('\n\n'));
  const acc = await getAccount();
  const sent: string[] = [];
  let usedId: string | null = null;
  for (const [i, texto] of globos.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1200));
    const res = await sendText(customer, texto, [usedId, acc?.sendId, acc?.id, account, acc?.webhookId]);
    sent.push(...res.ids);
    usedId = res.usedId ?? usedId;
  }
  if (usedId && acc?.sendId !== usedId) await setAccount({ ...((await getAccount()) ?? {}), sendId: usedId });
  await Promise.all(sent.map(markOwn));
  return appendChat(customer, { role: 'assistant', text: respuesta, at: Date.now() });
}

/** Repesca: el agente decide si le escribe una vez más a un cliente que dejó de contestar. true si le escribió. */
export async function followUpChat(customer: string, origin: string, horas: number): Promise<boolean> {
  const who = await usernameOf(customer);
  const reply = await agentReply(await getChat(customer), {
    chatId: customer,
    username: who,
    origin,
    resumedAt: await getResumedAt(customer),
    repesca: { horas },
  });
  if (!reply.mensajes.length) return false;
  await sendBubbles(customer, reply.mensajes);
  console.info(`[instagram] Repesca enviada (${reply.respuesta.length} caracteres)`);
  return true;
}

/**
 * Si el agente falla (API ocupada, respuesta mal armada…), reintenta una vez. Si vuelve a fallar, el chat
 * pasa a "Te necesitan" con el motivo y llega el aviso: así ningún cliente queda sin respuesta sin que se sepa.
 */
async function agentReplyOrReport(customer: string, who: string | null, origin: string) {
  let lastErr: unknown;
  for (let intento = 0; intento < 2; intento++) {
    if (intento > 0) await new Promise((r) => setTimeout(r, 5000));
    try {
      return await agentReply(await getChat(customer), { chatId: customer, username: who, origin, resumedAt: await getResumedAt(customer) });
    } catch (err) {
      lastErr = err;
      console.error(`[instagram] El agente falló (intento ${intento + 1})`, err);
    }
  }
  const motivo = (lastErr instanceof Error ? lastErr.message : String(lastErr)).slice(0, 200);
  const name = who ?? `cliente ${customer}`;
  const ultimo = (await getChat(customer)).filter((t) => t.role === 'user').at(-1)?.text ?? '';
  await Promise.all([
    markNeedsPerson(customer, { resumen: `El agente no pudo contestar (error: ${motivo}). Último mensaje: ${ultimo.slice(0, 200)}`, libros: [] }),
    notifyShop(
      `Instagram: ${name} quedó sin respuesta`,
      [`El agente falló dos veces y ${name} no recibió respuesta.`, `Último mensaje: ${ultimo}`, `Error: ${motivo}`, 'Respondé desde Instagram: https://www.instagram.com/direct/inbox/'].join('\n'),
    ),
    pushAdmin({ title: `⚠️ ${name} quedó sin respuesta`, body: ultimo.slice(0, 120) || 'El agente no pudo contestar.', url: '/admin/instagram#te-necesitan', tag: `ig-${customer}` }),
  ]).catch((err) => console.error('[instagram] No se pudo avisar la falla del agente', err));
  return null;
}

/** mid: mensaje que se está contestando. Si mientras tanto llegó otro, no se manda esta respuesta (la da ese otro). */
export async function replyToChat(customer: string, origin: string, account?: string, mid?: string) {
  const who = await usernameOf(customer);
  const reply = await agentReplyOrReport(customer, who, origin);
  if (!reply) return;
  // Mientras se armaba la respuesta escribió de nuevo el cliente, o contestaste vos a mano: no mandar dos veces lo mismo.
  // (Si ya creó un pedido o guardó un comprobante, se manda igual: el cliente lo tiene que saber.)
  if (mid && !reply.pedidos.length && !reply.comprobantes.length) {
    const [ultimo, pausado] = await Promise.all([getLatest(customer), isPaused(customer)]);
    if (pausado || (ultimo && ultimo !== mid)) {
      console.info('[instagram] Respuesta descartada: llegó otro mensaje o el chat quedó en pausa');
      return;
    }
  }
  console.info(`[instagram] Respuesta lista (${reply.mensajes.length} mensaje/s, ${reply.respuesta.length} caracteres, ${reply.pedidos.length} pedido/s nuevo/s)`);
  const chat = await sendBubbles(customer, reply.mensajes, account);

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

/**
 * Al reactivar un chat desde el panel: si el último mensaje es del cliente y nadie le contestó,
 * el agente le responde ahora (si no, recién contestaría cuando el cliente vuelva a escribir).
 */
export async function replyIfPending(customer: string, origin: string) {
  if ((await isAgentOff()) || !instagramConfigured() || !process.env.ANTHROPIC_API_KEY?.trim()) return;
  if (await isPaused(customer)) return;
  const chat = await getChat(customer);
  if (chat.at(-1)?.role !== 'user') return;
  try {
    await replyToChat(customer, origin);
  } catch (err) {
    console.error('[instagram] No se pudo contestar el mensaje pendiente al reactivar el chat', err);
  }
}
