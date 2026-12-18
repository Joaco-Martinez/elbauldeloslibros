import { upstashConfig, upstashPipeline } from '@/lib/upstash';

/**
 * Límite de intentos por clave (ej. la IP) en una ventana de tiempo.
 * Producción: Upstash (INCR + EXPIRE). En la compu: en memoria.
 */
const memory = new Map<string, { count: number; resetAt: number }>();

export async function hitLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const cfg = upstashConfig();
  if (cfg) {
    const [count] = await upstashPipeline(cfg, [
      ['INCR', `limite:${key}`],
      ['EXPIRE', `limite:${key}`, windowSeconds, 'NX'],
    ]);
    return Number(count) > max;
  }
  const now = Date.now();
  const hit = memory.get(key);
  if (!hit || hit.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return false;
  }
  hit.count += 1;
  return hit.count > max;
}
