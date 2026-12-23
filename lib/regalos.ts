import { randomInt } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ventasStore } from '@/lib/finanzas/datos';
import { avisoVigente, canjeAbierto, CODIGO_RE, normalizarCodigo, type AvisoId } from '@/lib/navidad';
import { orderStore } from '@/lib/orderStore';
import type { Order, OrderStatus } from '@/lib/orderTypes';
import { upstashConfig, upstashPipeline } from '@/lib/upstash';

/**
 * El baúl de regalos de cada cliente (promo de Navidad, ver lib/navidad.ts).
 *
 * - Cada email tiene un código propio (BAUL-XXXXXX) que se le manda por mail cuando se confirma su primer pago
 *   con regalo. El código es la "llave" del baúl: con él se consulta el saldo y se canjea (aunque se compre con otro email).
 * - El saldo NO se guarda aparte: sale de los pedidos. Así nunca se desincroniza:
 *     sumado   = regalos de sus pedidos con el pago confirmado (no cancelados) + los de ventas a mano que acreditó el equipo
 *     canjeado = canjes hechos con su código en pedidos no cancelados
 *   Si un pedido se cancela, su regalo deja de contar y su canje se devuelve solo.
 *
 * Se guarda: Upstash (hash "regalos:codigo" email → código y "regalos:email" código → email)
 * o, en local, .data/regalos.json.
 */

const PAGADO: OrderStatus[] = ['pago_confirmado', 'preparando', 'enviado', 'entregado'];
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const normEmail = (email: string) => email.trim().toLowerCase();

function nuevoCodigo() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return `BAUL-${s}`;
}

interface CodeStore {
  codeOf(email: string): Promise<string | null>;
  emailOf(code: string): Promise<string | null>;
  /** Guarda el código si el email todavía no tenía uno. Devuelve el que quedó. */
  claim(email: string, code: string): Promise<string>;
  /** Último aviso de vencimiento que se le mandó a este email. */
  avisoOf(email: string): Promise<string | null>;
  setAviso(email: string, aviso: string): Promise<void>;
}

function upstashCodes(cfg: { url: string; token: string }): CodeStore {
  return {
    async codeOf(email) {
      const [r] = await upstashPipeline(cfg, [['HGET', 'regalos:codigo', email]]);
      return typeof r === 'string' ? r : null;
    },
    async emailOf(code) {
      const [r] = await upstashPipeline(cfg, [['HGET', 'regalos:email', code]]);
      return typeof r === 'string' ? r : null;
    },
    async claim(email, code) {
      // HSETNX: si dos pedidos del mismo email llegan juntos, gana uno solo.
      const [taken] = await upstashPipeline(cfg, [['HSETNX', 'regalos:email', code, email]]);
      if (taken !== 1) throw new Error('codigo-repetido');
      const [set] = await upstashPipeline(cfg, [['HSETNX', 'regalos:codigo', email, code]]);
      if (set === 1) return code;
      await upstashPipeline(cfg, [['HDEL', 'regalos:email', code]]);
      return (await this.codeOf(email))!;
    },
    async avisoOf(email) {
      const [r] = await upstashPipeline(cfg, [['HGET', 'regalos:aviso', email]]);
      return typeof r === 'string' ? r : null;
    },
    async setAviso(email, aviso) {
      await upstashPipeline(cfg, [['HSET', 'regalos:aviso', email, aviso]]);
    },
  };
}

function fileCodes(file: string): CodeStore {
  let queue: Promise<unknown> = Promise.resolve();
  type Data = { codigo: Record<string, string>; email: Record<string, string>; aviso?: Record<string, string> };
  async function read(): Promise<Data> {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8')) as Data;
    } catch {
      return { codigo: {}, email: {} };
    }
  }
  async function write(data: Data) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
  }
  return {
    async codeOf(email) {
      return (await read()).codigo[email] ?? null;
    },
    async emailOf(code) {
      return (await read()).email[code] ?? null;
    },
    claim(email, code) {
      const run = queue.then(async () => {
        const data = await read();
        if (data.codigo[email]) return data.codigo[email];
        if (data.email[code]) throw new Error('codigo-repetido');
        data.codigo[email] = code;
        data.email[code] = email;
        await write(data);
        return code;
      });
      queue = run.catch(() => undefined);
      return run;
    },
    async avisoOf(email) {
      return (await read()).aviso?.[email] ?? null;
    },
    setAviso(email, aviso) {
      const run = queue.then(async () => {
        const data = await read();
        data.aviso = { ...data.aviso, [email]: aviso };
        await write(data);
      });
      queue = run.catch(() => undefined);
      return run;
    },
  };
}

const cfg = upstashConfig();
const codes: CodeStore = cfg ? upstashCodes(cfg) : fileCodes(path.join(process.cwd(), '.data', 'regalos.json'));

/** El código del baúl de este email (lo crea si no tiene). */
export async function codigoDe(email: string): Promise<string> {
  const e = normEmail(email);
  const existing = await codes.codeOf(e);
  if (existing) return existing;
  for (let i = 0; i < 5; i++) {
    try {
      return await codes.claim(e, nuevoCodigo());
    } catch (err) {
      if ((err as Error).message !== 'codigo-repetido') throw err;
    }
  }
  throw new Error('No se pudo crear el código de regalos');
}

/** Email dueño de un código (null si no existe o está mal escrito). */
export async function emailDeCodigo(raw: string): Promise<string | null> {
  const code = normalizarCodigo(raw);
  if (!CODIGO_RE.test(code)) return null;
  return codes.emailOf(code);
}

export interface Baul {
  /** Regalos acreditados (pagos confirmados). */
  sumado: number;
  /** Regalos de pedidos que todavía esperan el pago. */
  pendiente: number;
  /** Regalos ya usados en canjes. */
  canjeado: number;
  /** Lo que se puede canjear hoy (0 si ya venció el plazo de canje). */
  disponible: number;
}

/** Todos los baúles con regalos acreditados (email → saldo y nombre), calculados en una sola pasada. */
export async function baulesConSaldo(): Promise<{ email: string; nombre: string; baul: Baul }[]> {
  const [orders, ventas] = await Promise.all([orderStore.list(5000), ventasStore.all()]);
  const map = new Map<string, { nombre: string; sumado: number; pendiente: number; canjeado: number }>();
  const get = (email: string) => {
    let b = map.get(email);
    if (!b) map.set(email, (b = { nombre: '', sumado: 0, pendiente: 0, canjeado: 0 }));
    return b;
  };
  for (const o of orders) {
    if (o.regalo) {
      const b = get(normEmail(o.customer.email));
      if (!b.nombre) b.nombre = o.customer.nombre;
      if (PAGADO.includes(o.status)) b.sumado += o.regalo;
      else if (o.status === 'recibido') b.pendiente += o.regalo;
    }
    if (o.canje && o.status !== 'cancelado') get(o.canje.email).canjeado += o.canje.costo;
  }
  for (const v of Object.values(ventas)) {
    if (!v.regalo) continue;
    const b = get(v.regalo.email);
    if (!b.nombre && v.cliente && !v.cliente.startsWith('@')) b.nombre = v.cliente;
    b.sumado += v.regalo.monto;
  }
  const abierto = canjeAbierto();
  return [...map.entries()]
    .filter(([, b]) => b.sumado > 0)
    .map(([email, b]) => ({
      email,
      nombre: b.nombre,
      baul: { sumado: b.sumado, pendiente: b.pendiente, canjeado: b.canjeado, disponible: abierto ? Math.max(0, b.sumado - b.canjeado) : 0 },
    }));
}

/**
 * Cron diario: manda el aviso de vencimiento que toque (ver AVISOS en lib/navidad.ts) a quien tenga regalos
 * sin canjear. Cada aviso llega una sola vez por cliente. Tope por corrida para no pasar el límite diario de Gmail:
 * los que quedan salen al día siguiente.
 */
export async function enviarAvisosRegalos(
  send: (to: string, aviso: AvisoId, datos: { nombre: string; codigo: string; disponible: number }) => Promise<'sent' | 'skipped' | 'failed'>,
  tope = 150,
): Promise<number> {
  const aviso = avisoVigente();
  if (!aviso) return 0;
  let enviados = 0;
  for (const { email, nombre, baul } of await baulesConSaldo()) {
    if (enviados >= tope) break;
    if (baul.disponible <= 0) continue;
    if ((await codes.avisoOf(email)) === aviso.id) continue;
    const r = await send(email, aviso.id, { nombre, codigo: await codigoDe(email), disponible: baul.disponible });
    // Sin mail configurado ('skipped') no se marca: así sale cuando se configure.
    if (r === 'sent') {
      await codes.setAviso(email, aviso.id);
      enviados++;
    }
  }
  return enviados;
}

/** Saldo del baúl de un email, calculado desde los pedidos. `excluir`: un pedido que no se cuenta (el que se está armando). */
export async function baulDe(email: string, excluir?: string): Promise<Baul> {
  const e = normEmail(email);
  const [todos, ventas] = await Promise.all([orderStore.list(5000), ventasStore.all()]);
  const orders = todos.filter((o) => o.id !== excluir);
  let sumado = 0;
  let pendiente = 0;
  let canjeado = 0;
  for (const o of orders) {
    if (o.regalo && normEmail(o.customer.email) === e) {
      if (PAGADO.includes(o.status)) sumado += o.regalo;
      else if (o.status === 'recibido') pendiente += o.regalo;
    }
    if (o.canje && o.canje.email === e && o.status !== 'cancelado') canjeado += o.canje.costo;
  }
  for (const v of Object.values(ventas)) if (v.regalo?.email === e) sumado += v.regalo.monto;
  const disponible = canjeAbierto() ? Math.max(0, sumado - canjeado) : 0;
  return { sumado, pendiente, canjeado, disponible };
}

/** ¿Este pedido acaba de sumar regalos que hay que avisar? (pasó a pago confirmado con regalo). */
export const sumaRegalos = (order: Order) => Boolean(order.regalo) && PAGADO.includes(order.status);
