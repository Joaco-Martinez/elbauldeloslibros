import { followUpChat } from './responder';
import { instagramConfigured } from './graph';
import { claimFollowUp, getChat, isAgentOff, isPaused, lockFollowUpSweep, pausedRecently, recentChats } from './store';

/**
 * Repesca: si un cliente mostró interés (le pasamos precio, recomendaciones, el catálogo o quedó un pedido a medias)
 * y dejó de contestar, el agente le escribe UNA vez más.
 * - Espera IG_REPESCA_HORAS (4 h por defecto) desde el último mensaje del agente.
 * - Solo dentro de las 24 h desde el último mensaje del cliente (después Instagram no deja escribirle).
 * - Solo de 9 a 22 h (Argentina), nunca en chats pausados o donde respondiste vos en las últimas 24 h.
 * - Una vez por cada silencio del cliente: si vuelve a escribir y otra vez deja de contestar, puede haber otra.
 * - El agente decide si corresponde (si dijo que no, ya pagó o se despidió, no le escribe).
 * Se apaga con IG_REPESCA_APAGADA=1. La disparan el webhook de Instagram y /api/cron/repesca.
 */

const HOUR = 60 * 60 * 1000;
const VENTANA_HORAS = 23; // Instagram permite escribir hasta 24 h después del último mensaje del cliente.
const MAX_POR_VUELTA = 10;
/** Chats de antes de la repesca: no se tocan (no se sabía cuáles respondiste a mano). */
const DESDE = Date.parse('2026-12-18T23:30:00Z');

const horasDeEspera = () => Number(process.env.IG_REPESCA_HORAS) || 4;

function horaArgentina(now = Date.now()) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: 'numeric', hourCycle: 'h23' }).format(now));
}

export interface ResultadoRepesca {
  revisados: number;
  candidatos: number;
  enviados: number;
  motivo?: string;
}

export async function repescar(origin: string): Promise<ResultadoRepesca> {
  const res: ResultadoRepesca = { revisados: 0, candidatos: 0, enviados: 0 };
  if (process.env.IG_REPESCA_APAGADA === '1') return { ...res, motivo: 'repesca apagada' };
  if ((await isAgentOff()) || !instagramConfigured() || !process.env.ANTHROPIC_API_KEY?.trim()) return { ...res, motivo: 'agente apagado' };
  const hora = horaArgentina();
  if (hora < 9 || hora >= 22) return { ...res, motivo: 'fuera de horario' };
  if (!(await lockFollowUpSweep())) return { ...res, motivo: 'ya se revisó hace poco' };

  const now = Date.now();
  const espera = horasDeEspera();
  for (const { id, at } of await recentChats(100)) {
    if (now - at > VENTANA_HORAS * HOUR) break; // la lista viene del más nuevo al más viejo
    res.revisados++;
    if ((await isPaused(id)) || (await pausedRecently(id))) continue;
    const chat = await getChat(id);
    const last = chat.at(-1);
    if (last?.role !== 'assistant' || now - last.at < espera * HOUR) continue;
    const lastUser = chat.findLast((t) => t.role === 'user');
    if (!lastUser || lastUser.at < DESDE || now - lastUser.at > VENTANA_HORAS * HOUR) continue;
    // Si respondiste vos a mano después del último mensaje del cliente, no se mete.
    if (chat.slice(chat.lastIndexOf(lastUser)).some((t) => t.manual)) continue;
    // Algo concreto en el aire: el agente ya le pasó algún precio o el link al catálogo.
    if (!chat.some((t) => t.role === 'assistant' && (t.text.includes('$') || t.text.includes('/catalogo')))) continue;
    if (!(await claimFollowUp(id, lastUser.at))) continue;
    res.candidatos++;
    try {
      if (await followUpChat(id, origin, Math.round((now - last.at) / HOUR))) res.enviados++;
    } catch (err) {
      console.error('[instagram] No se pudo hacer la repesca', err);
    }
    if (res.candidatos >= MAX_POR_VUELTA) break;
  }
  console.info('[instagram] Repesca', JSON.stringify(res));
  return res;
}
