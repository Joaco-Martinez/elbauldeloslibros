import { promises as fs } from 'node:fs';
import path from 'node:path';
import { upstashConfig, upstashPipeline } from '@/lib/upstash';

/**
 * Guardado simple "id → dato" para el libro de ventas, gastos, compras, costos y la historia del stock.
 * - En producción: un hash de Upstash Redis por cada tipo (ej. "fin:ventas").
 * - En la compu: .data/<nombre>.json
 */
export interface HashStore<T> {
  all(): Promise<Record<string, T>>;
  get(id: string): Promise<T | null>;
  set(id: string, value: T): Promise<void>;
  remove(id: string): Promise<void>;
}

function upstashHash<T>(cfg: { url: string; token: string }, key: string): HashStore<T> {
  return {
    async all() {
      const [raw] = await upstashPipeline(cfg, [['HGETALL', key]]);
      const out: Record<string, T> = {};
      if (Array.isArray(raw)) {
        for (let i = 0; i + 1 < raw.length; i += 2) {
          try {
            out[String(raw[i])] = JSON.parse(String(raw[i + 1])) as T;
          } catch {
            // dato roto: se ignora
          }
        }
      }
      return out;
    },
    async get(id) {
      const [raw] = await upstashPipeline(cfg, [['HGET', key, id]]);
      return typeof raw === 'string' ? (JSON.parse(raw) as T) : null;
    },
    async set(id, value) {
      await upstashPipeline(cfg, [['HSET', key, id, JSON.stringify(value)]]);
    },
    async remove(id) {
      await upstashPipeline(cfg, [['HDEL', key, id]]);
    },
  };
}

function fileHash<T>(file: string): HashStore<T> {
  let queue: Promise<unknown> = Promise.resolve();
  const read = async (): Promise<Record<string, T>> => {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8')) as Record<string, T>;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw err;
    }
  };
  const write = async (all: Record<string, T>) => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(all, null, 2), 'utf8');
    await fs.rename(`${file}.tmp`, file);
  };
  const serial = <R>(fn: () => Promise<R>): Promise<R> => {
    const run = queue.then(fn);
    queue = run.catch(() => undefined);
    return run;
  };
  return {
    all: () => serial(read),
    get: (id) => serial(async () => (await read())[id] ?? null),
    set: (id, value) =>
      serial(async () => {
        const all = await read();
        all[id] = value;
        await write(all);
      }),
    remove: (id) =>
      serial(async () => {
        const all = await read();
        delete all[id];
        await write(all);
      }),
  };
}

export function hashStore<T>(name: string): HashStore<T> {
  const cfg = upstashConfig();
  return cfg ? upstashHash<T>(cfg, `fin:${name}`) : fileHash<T>(path.join(process.cwd(), '.data', `fin-${name}.json`));
}
