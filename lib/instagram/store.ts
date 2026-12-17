import { upstashConfig, upstashPipeline } from '@/lib/upstash';

/**
 * Lo que el agente de Instagram recuerda de cada chat (en Upstash Redis; en la compu, en memoria).
 * - ig:chat:<id>     últimos mensajes de la charla (7 días desde el último mensaje).
 * - ig:pausa:<id>    el agente no contesta ese chat (porque respondiste vos o pidió una persona).
 * - ig:visto:<mid>   mensajes ya procesados (Instagram a veces manda el mismo aviso dos veces).
 * - ig:propio:<mid>  mensajes que mandó el agente (para distinguirlos de los que mandás vos a mano).
 * - ig:ultimo:<id>   último mensaje recibido (si el cliente manda varios seguidos, se contesta una vez).
 * - ig:aviso:<id>    ya se mandó el mail de "listo para comprar" (uno por día por chat).
 */

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  at: number;
}

const DAY = 24 * 60 * 60;
const CHAT_TTL = 7 * DAY;
const MAX_TURNS = 30;

const memory = new Map<string, { value: string; expires: number }>();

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
  await run([['SET', `ig:pausa:${id}`, reason, 'EX', Math.round(hours * 3600)]]);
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
