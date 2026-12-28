import { upstashConfig, upstashPipeline } from '@/lib/upstash';

/**
 * Lo que el agente de Instagram recuerda de cada chat (en Upstash Redis; en la compu, en memoria).
 * - ig:chat:<id>     últimos mensajes de la charla (7 días desde el último mensaje).
 * - ig:pausa:<id>    el agente no contesta ese chat (porque respondiste vos o pidió una persona).
 * - ig:visto:<mid>   mensajes ya procesados (Instagram a veces manda el mismo aviso dos veces).
 * - ig:propio:<mid>  mensajes que mandó el agente (para distinguirlos de los que mandás vos a mano).
 * - ig:ultimo:<id>   último mensaje recibido (si el cliente manda varios seguidos, se contesta una vez).
 * - ig:aviso:<id>    ya se mandó el aviso de "necesita una persona" (uno por día por chat).
 * - ig:pedidos:<id>  pedidos que armó el agente en ese chat (60 días).
 * - ig:usuario:<id>  @usuario del cliente (para el panel y los avisos).
 * - ig:chats         chats con su último mensaje (lista del panel, sorted set).
 * - ig:apagado       interruptor general desde el panel (además de IG_AGENTE_APAGADO).
 * - ig:necesitan     chats que pidieron una persona y nadie marcó como atendidos (sorted set).
 * - ig:necesita:<id> qué quiere ese cliente (resumen del agente, 14 días).
 * - ig:pausado:<id>  el chat estuvo en pausa en las últimas 24 h (la repesca no le escribe).
 * - ig:repescado2:<id> último mensaje del cliente al que ya se le hizo repesca (7 días).
 * - ig:repesca      candado: una revisión de repesca a la vez (10 min).
 */

export interface Attachment {
  /** image o file (lo que manda el cliente), story (historia que responde) post (publicación, reel o historia compartida) o ad (anuncio desde el que escribió). */
  type: string;
  url: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  at: number;
  /** Fotos o archivos que mandó el cliente en ese mensaje (links de Instagram: vencen en unos días). */
  attachments?: Attachment[];
  /** Lo escribió una persona del equipo a mano desde Instagram (no el agente). */
  manual?: boolean;
}

const DAY = 24 * 60 * 60;
const CHAT_TTL = 7 * DAY;
const MAX_TURNS = 30;

// Sin Redis: en memoria, compartida por todo el proceso (el webhook y el panel se cargan como módulos distintos).
const shared = globalThis as typeof globalThis & {
  __igMemory?: Map<string, { value: string; expires: number }>;
  __igMemoryZ?: Map<string, Map<string, number>>;
};
const memory = (shared.__igMemory ??= new Map<string, { value: string; expires: number }>());
const memoryZ = (shared.__igMemoryZ ??= new Map<string, Map<string, number>>());

async function run(commands: (string | number)[][]): Promise<unknown[]> {
  const cfg = upstashConfig();
  if (cfg) return upstashPipeline(cfg, commands);
  // Sin Redis (en la compu): mismo comportamiento, en memoria.
  const now = Date.now();
  return commands.map(([cmd, key, ...args]) => {
    const k = String(key);
    const hit = memory.get(k);
    const alive = hit && hit.expires > now ? hit : undefined;
    const ex = (i: number) => (args[i] === 'EX' ? Number(args[i + 1]) : 0);
    switch (cmd) {
      case 'GET':
        return alive?.value ?? null;
      case 'SET': {
        const nx = args.includes('NX');
        if (nx && alive) return null;
        const exIdx = args.indexOf('EX');
        memory.set(k, { value: String(args[0]), expires: exIdx >= 0 ? now + ex(exIdx) * 1000 : Infinity });
        return 'OK';
      }
      case 'DEL':
        memory.delete(k);
        return 1;
      case 'EXPIRE':
        if (alive) alive.expires = now + Number(args[0]) * 1000;
        return alive ? 1 : 0;
      case 'ZADD': {
        const z = memoryZ.get(k) ?? new Map<string, number>();
        z.set(String(args[1]), Number(args[0]));
        memoryZ.set(k, z);
        return 1;
      }
      case 'ZREM': {
        const z = memoryZ.get(k);
        return z?.delete(String(args[0])) ? 1 : 0;
      }
      case 'ZRANGE': {
        // Solo el uso de acá: ZRANGE key 0 n-1 REV WITHSCORES
        const n = Number(args[1]) + 1;
        const sorted = [...(memoryZ.get(k) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
        return sorted.flatMap(([m, score]) => [m, String(score)]);
      }
      default:
        throw new Error(`Comando no soportado en memoria: ${cmd}`);
    }
  });
}

/** true si es la primera vez que se ve este mensaje. */
export async function firstTime(mid: string): Promise<boolean> {
  const [res] = await run([['SET', `ig:visto:${mid}`, '1', 'NX', 'EX', 2 * DAY]]);
  return res === 'OK';
}

export async function getChat(id: string): Promise<ChatTurn[]> {
  const [raw] = await run([['GET', `ig:chat:${id}`]]);
  if (typeof raw !== 'string') return [];
  try {
    return JSON.parse(raw) as ChatTurn[];
  } catch {
    return [];
  }
}

export async function appendChat(id: string, turn: ChatTurn): Promise<ChatTurn[]> {
  const chat = [...(await getChat(id)), turn].slice(-MAX_TURNS);
  await run([['SET', `ig:chat:${id}`, JSON.stringify(chat), 'EX', CHAT_TTL]]);
  return chat;
}

export async function isPaused(id: string): Promise<boolean> {
  const [raw] = await run([['GET', `ig:pausa:${id}`]]);
  return raw !== null && raw !== undefined;
}

export async function pause(id: string, hours: number, reason: string) {
  await run([
    ['SET', `ig:pausa:${id}`, reason, 'EX', Math.round(hours * 3600)],
    ['SET', `ig:pausado:${id}`, '1', 'EX', Math.round(hours * 3600) + DAY],
  ]);
}

/** El chat estuvo en pausa hace poco (respondiste vos, pidió una persona o lo pausaste desde el panel). */
export async function pausedRecently(id: string): Promise<boolean> {
  const [raw] = await run([['GET', `ig:pausado:${id}`]]);
  return raw !== null && raw !== undefined;
}

/** Reserva la repesca de este silencio del cliente (true si todavía no se hizo). */
export async function claimFollowUp(id: string, lastUserAt: number): Promise<boolean> {
  const [raw] = await run([['GET', `ig:repescado2:${id}`]]);
  if (raw === String(lastUserAt)) return false;
  await run([['SET', `ig:repescado2:${id}`, String(lastUserAt), 'EX', 7 * DAY]]);
  return true;
}

/** Candado para no correr dos revisiones de repesca a la vez (true si se pudo tomar). */
export async function lockFollowUpSweep(seconds = 600): Promise<boolean> {
  const [res] = await run([['SET', 'ig:repesca', '1', 'NX', 'EX', seconds]]);
  return res === 'OK';
}

export async function markOwn(mid: string) {
  await run([['SET', `ig:propio:${mid}`, '1', 'EX', 2 * DAY]]);
}

export async function isOwn(mid: string): Promise<boolean> {
  const [raw] = await run([['GET', `ig:propio:${mid}`]]);
  return raw !== null && raw !== undefined;
}

export async function setLatest(id: string, mid: string) {
  await run([['SET', `ig:ultimo:${id}`, mid, 'EX', DAY]]);
}

export async function getLatest(id: string): Promise<string | null> {
  const [raw] = await run([['GET', `ig:ultimo:${id}`]]);
  return typeof raw === 'string' ? raw : null;
}

/** true si todavía no se avisó hoy por este chat. */
export async function firstNotice(id: string, kind: string): Promise<boolean> {
  const [res] = await run([['SET', `ig:aviso:${kind}:${id}`, '1', 'NX', 'EX', DAY]]);
  return res === 'OK';
}

/** Texto que el agente está por mandar (el "eco" de Instagram puede llegar antes de que se guarde el id). */
export async function setPending(id: string, text: string) {
  await run([['SET', `ig:pendiente:${id}`, text, 'EX', 120]]);
}

export async function getPending(id: string): Promise<string | null> {
  const [raw] = await run([['GET', `ig:pendiente:${id}`]]);
  return typeof raw === 'string' ? raw : null;
}

export async function unpause(id: string) {
  await run([['DEL', `ig:pausa:${id}`]]);
}

/** Motivo de la pausa del chat, o null si el agente está contestando. */
export async function pauseReason(id: string): Promise<string | null> {
  const [raw] = await run([['GET', `ig:pausa:${id}`]]);
  return typeof raw === 'string' ? raw : null;
}

/** Interruptor general del panel. */
export async function isAgentOff(): Promise<boolean> {
  if (process.env.IG_AGENTE_APAGADO === '1') return true;
  const [raw] = await run([['GET', 'ig:apagado']]);
  return raw === '1';
}

export async function setAgentOff(off: boolean) {
  await run([off ? ['SET', 'ig:apagado', '1'] : ['DEL', 'ig:apagado']]);
}

/** Anota el chat en la lista del panel. */
export async function touchChat(id: string, at = Date.now()) {
  await run([['ZADD', 'ig:chats', at, id]]);
}

/** Chats más recientes primero: [{ id, at }]. */
export async function recentChats(limit = 50): Promise<{ id: string; at: number }[]> {
  const [raw] = await run([['ZRANGE', 'ig:chats', 0, limit - 1, 'REV', 'WITHSCORES']]);
  if (!Array.isArray(raw)) return [];
  const out: { id: string; at: number }[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) out.push({ id: String(raw[i]), at: Number(raw[i + 1]) });
  return out;
}

/** Charlas de los últimos 7 días donde se pasó el alias y después no llegó un comprobante ni se confirmó el pago. */
export async function unpaidAliasChats(): Promise<{ id: string; turns: ChatTurn[]; aliasAt: number; respondio: boolean }[]> {
  const ids = (await recentChats(1000)).filter((c) => c.at > Date.now() - CHAT_TTL * 1000).map((c) => c.id);
  const lotes: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) lotes.push(ids.slice(i, i + 100));
  const raws = (await Promise.all(lotes.map((l) => run(l.map((id) => ['GET', `ig:chat:${id}`]))))).flat();
  return raws
    .flatMap((raw, i) => {
      if (typeof raw !== 'string') return [];
      let turns: ChatTurn[];
      try {
        turns = JSON.parse(raw) as ChatTurn[];
      } catch {
        return [];
      }
      const at = turns.findLastIndex((t) => t.role === 'assistant' && /\b(alias|c[bv]u)\b\s*:|\b\d{22}\b|\bbaul\.arq\b/i.test(t.text));
      if (at < 0) return [];
      const despues = turns.slice(at + 1);
      const pago = despues.some((t) =>
        t.role === 'user'
          ? t.attachments?.some((a) => a.type === 'image' || a.type === 'file')
          : /confirmamos (tu|el) pago|pago confirmado|recibimos (tu|el) pago/i.test(t.text),
      );
      return pago ? [] : [{ id: ids[i], turns, aliasAt: turns[at].at, respondio: despues.some((t) => t.role === 'user') }];
    })
    .sort((a, b) => b.aliasAt - a.aliasAt);
}

export async function setUsername(id: string, username: string) {
  await run([['SET', `ig:usuario:${id}`, username, 'EX', 30 * DAY]]);
}

export async function getCachedUsername(id: string): Promise<string | null> {
  const [raw] = await run([['GET', `ig:usuario:${id}`]]);
  return typeof raw === 'string' ? raw : null;
}

/** Pedidos que armó el agente en este chat (el más nuevo al final). */
export async function chatOrders(id: string): Promise<string[]> {
  const [raw] = await run([['GET', `ig:pedidos:${id}`]]);
  if (typeof raw !== 'string') return [];
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function addChatOrder(id: string, orderId: string) {
  const list = [...(await chatOrders(id)).filter((o) => o !== orderId), orderId].slice(-10);
  await run([['SET', `ig:pedidos:${id}`, JSON.stringify(list), 'EX', 60 * DAY]]);
}

export interface ConnectedAccount {
  /** Id de la cuenta según el token (botón "Conectar la cuenta"). Vacío si todavía no se conectó. */
  id?: string;
  username?: string;
  /** ISO: cuándo se suscribió desde el panel. */
  subscribedAt?: string;
  /** Id de la cuenta que viene en los avisos de Meta (entry.id). Puede no coincidir con `id`. */
  webhookId?: string;
  /** Id con el que Meta aceptó el último mensaje enviado. */
  sendId?: string;
}

/** Cuenta de Instagram del Baúl (la que contesta). Se guarda desde el panel o desde los avisos de Meta. */
export async function getAccount(): Promise<ConnectedAccount | null> {
  const [raw] = await run([['GET', 'ig:cuenta']]);
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as ConnectedAccount;
  } catch {
    return null;
  }
}

export async function setAccount(account: ConnectedAccount) {
  await run([['SET', 'ig:cuenta', JSON.stringify(account)]]);
}

export interface NeedsPerson {
  id: string;
  /** ms */
  at: number;
  resumen: string;
  libros: string[];
}

/** El cliente pidió una persona (o el agente no pudo resolver): queda en "Te necesitan" del panel. */
export async function markNeedsPerson(id: string, info: { resumen: string; libros: string[] }) {
  const at = Date.now();
  await run([
    ['SET', `ig:necesita:${id}`, JSON.stringify({ ...info, at }), 'EX', 14 * DAY],
    ['ZADD', 'ig:necesitan', at, id],
  ]);
}

/** "Ya lo atendí": sale de la lista. */
export async function resolveNeedsPerson(id: string) {
  await run([
    ['ZREM', 'ig:necesitan', id],
    ['DEL', `ig:necesita:${id}`],
  ]);
}

/** Chats que esperan a una persona, el más nuevo primero. */
export async function needsPersonList(limit = 50): Promise<NeedsPerson[]> {
  const [raw] = await run([['ZRANGE', 'ig:necesitan', 0, limit - 1, 'REV', 'WITHSCORES']]);
  if (!Array.isArray(raw)) return [];
  const out: NeedsPerson[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const id = String(raw[i]);
    const [detail] = await run([['GET', `ig:necesita:${id}`]]);
    if (typeof detail !== 'string') {
      // Venció el detalle (14 días): se limpia de la lista.
      await run([['ZREM', 'ig:necesitan', id]]);
      continue;
    }
    try {
      const d = JSON.parse(detail) as { resumen?: string; libros?: string[]; at?: number };
      out.push({ id, at: d.at ?? Number(raw[i + 1]), resumen: d.resumen ?? '', libros: Array.isArray(d.libros) ? d.libros : [] });
    } catch {
      out.push({ id, at: Number(raw[i + 1]), resumen: '', libros: [] });
    }
  }
  return out;
}

/** El equipo reactivó el agente en este chat (para que no vuelva a derivar por lo ya resuelto). */
export async function setResumedAt(id: string, at = Date.now()) {
  await run([['SET', `ig:retomado:${id}`, String(at), 'EX', 30 * DAY]]);
}

export async function getResumedAt(id: string): Promise<number | null> {
  const [raw] = await run([['GET', `ig:retomado:${id}`]]);
  const n = Number(raw);
  return raw !== null && raw !== undefined && Number.isFinite(n) ? n : null;
}
