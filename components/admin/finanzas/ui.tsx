import type { ReactNode } from 'react';

/** Piezas del panel de números (sin estado: sirven en el servidor y en el navegador). */

export const finInput =
  'h-11 w-full rounded-[12px] border-[1.5px] border-ink bg-cream px-3.5 text-[14px] font-medium text-ink focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-forest';

export const $ = (n: number) => `${n < 0 ? '−' : ''}$ ${Math.abs(Math.round(n)).toLocaleString('es-AR')}`;
export const pct = (n: number, dec = 0) => `${(n * 100).toLocaleString('es-AR', { maximumFractionDigits: dec })}%`;
/** "$ 1,2 M" / "$ 350 mil" para ejes. */
export const corto = (n: number) => {
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 1_000_000) return `${s}$ ${(a / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`;
  if (a >= 1000) return `${s}$ ${Math.round(a / 1000)} mil`;
  return `${s}$ ${Math.round(a)}`;
};
export const fechaCorta = (ymd: string) => `${+ymd.slice(8, 10)}/${+ymd.slice(5, 7)}/${ymd.slice(2, 4)}`;

export function Campo({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-wide">{label}</span>
      {children}
    </label>
  );
}

export function Bloque({ title, hint, children, id }: { title: string; hint?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} aria-label={title} className="mt-12 scroll-mt-6">
      <h2 className="display t-category text-rust">{title}</h2>
      {hint && <p className="mt-2 max-w-[75ch] text-[13px] font-medium leading-[1.5]">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Variación contra el período anterior. `menosEsMejor` para gastos. */
function Delta({ actual, anterior, menosEsMejor = false }: { actual: number; anterior: number; menosEsMejor?: boolean }) {
  if (!anterior) return <span className="text-[12px] font-medium opacity-70">sin datos del período anterior</span>;
  const d = (actual - anterior) / Math.abs(anterior);
  if (Math.abs(d) < 0.005) return <span className="text-[12px] font-bold">= igual que el período anterior</span>;
  const bueno = menosEsMejor ? d < 0 : d > 0;
  return (
    <span className={`text-[12px] font-bold ${bueno ? 'text-forest' : 'text-brick'}`}>
      {d > 0 ? '▲' : '▼'} {pct(Math.abs(d))} <span className="font-medium text-ink">vs. período anterior</span>
    </span>
  );
}

export function Kpi({
  label,
  value,
  actual,
  anterior,
  menosEsMejor,
  hint,
  tone = 'cream',
}: {
  label: string;
  value: string;
  actual?: number;
  anterior?: number;
  menosEsMejor?: boolean;
  hint?: ReactNode;
  tone?: 'cream' | 'forest';
}) {
  const dark = tone === 'forest';
  return (
    <div className={`rounded-card border-2 p-4 ${dark ? 'border-forest bg-forest text-cream' : 'border-beige bg-cream'}`}>
      <p className="text-[12px] font-bold uppercase tracking-wide">{label}</p>
      <p className="display mt-1 text-[1.9rem] leading-none">{value}</p>
      <div className={`mt-2 min-h-[18px] ${dark ? '[&_*]:!text-cream' : ''}`}>
        {actual !== undefined && anterior !== undefined && <Delta actual={actual} anterior={anterior} menosEsMejor={menosEsMejor} />}
      </div>
      {hint && <p className="mt-1 text-[12px] font-medium leading-[1.4]">{hint}</p>}
    </div>
  );
}

/** Barritas sin ejes para las tarjetas: la forma del período, con la primera y la última fecha. */
export function MiniBarras({ data, titulo }: { data: Barra[]; titulo: string }) {
  const W = 240;
  const H = 52;
  const max = Math.max(0, ...data.map((d) => d.value));
  const min = Math.min(0, ...data.map((d) => d.value));
  const y = (v: number) => 2 + ((max - v) / (max - min || 1)) * (H - 4);
  const slot = W / Math.max(1, data.length);
  const bw = Math.max(1.5, Math.min(26, slot * 0.76));
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${titulo}, del ${data[0]?.label} al ${data[data.length - 1]?.label}`}>
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-beige" strokeWidth={1.5} />
        {data.map((d, i) => (
          <g key={i} className="group">
            <title>{d.detalle}</title>
            <rect x={i * slot} y={0} width={slot} height={H} className="fill-transparent" />
            {d.value !== 0 && (
              <rect
                x={i * slot + (slot - bw) / 2}
                y={Math.min(y(d.value), y(0))}
                width={bw}
                height={Math.max(1.5, Math.abs(y(d.value) - y(0)))}
                rx={Math.min(3, bw / 2)}
                className={`${d.value < 0 ? 'fill-brick' : 'fill-forest'} transition-opacity group-hover:opacity-70`}
              />
            )}
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 flex justify-between text-[11px] font-medium" aria-hidden="true">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </figcaption>
    </figure>
  );
}

/** Tarjeta del resumen: un número grande, su gráfico y una aclaración corta. */
export function Tarjeta({
  label,
  value,
  hint,
  barras,
  actual,
  anterior,
  menosEsMejor,
  children,
}: {
  label: string;
  value: string;
  hint: string;
  barras?: Barra[];
  actual?: number;
  anterior?: number;
  menosEsMejor?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-card border-2 border-beige bg-cream p-3.5 sm:p-5">
      <p className="text-[13px] font-bold leading-[1.3]">{label}</p>
      <p className="display mt-1 whitespace-nowrap text-[1.35rem] leading-tight sm:text-[2rem]">{value}</p>
      {actual !== undefined && Boolean(anterior) && (
        <p className="mt-1">
          <Delta actual={actual} anterior={anterior!} menosEsMejor={menosEsMejor} />
        </p>
      )}
      <div className="mt-auto">
        {barras && <MiniBarras data={barras} titulo={label} />}
        {children}
        <p className="mt-2 text-[12px] font-medium leading-[1.4]">{hint}</p>
      </div>
    </div>
  );
}

// ── Gráficos (SVG simple; al pasar el mouse muestran el detalle) ─────────────────

export interface Barra {
  label: string;
  value: number;
  /** Texto al pasar el mouse. */
  detalle: string;
}

/** Barras verticales de una sola serie. Las negativas (pérdida) bajan del cero en color ladrillo. */
/** `ancho`: más o menos los píxeles que ocupa en pantalla, así el texto queda de tamaño normal. */
export function GraficoBarras({ data, titulo, alto = 180, ancho = 1100 }: { data: Barra[]; titulo: string; alto?: number; ancho?: number }) {
  const W = ancho;
  const H = alto;
  const top = 14;
  const bottom = 22;
  const left = 64;
  const max = Math.max(0, ...data.map((d) => d.value));
  const min = Math.min(0, ...data.map((d) => d.value));
  const span = max - min || 1;
  const y = (v: number) => top + ((max - v) / span) * (H - top - bottom);
  const slot = (W - left) / Math.max(1, data.length);
  const bw = Math.max(2, Math.min(36, slot - 2));
  const cada = Math.ceil(data.length / 12);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={titulo}>
        <line x1={left} x2={W} y1={y(max)} y2={y(max)} className="stroke-beige" strokeWidth={1} />
        <text x={left - 6} y={y(max) + 4} textAnchor="end" className="fill-ink text-[11px] font-medium">
          {corto(max)}
        </text>
        {min < 0 && (
          <text x={left - 6} y={y(min) + 4} textAnchor="end" className="fill-ink text-[11px] font-medium">
            {corto(min)}
          </text>
        )}
        {data.map((d, i) => {
          const x = left + i * slot + (slot - bw) / 2;
          const y0 = y(0);
          const y1 = y(d.value);
          const h = Math.abs(y1 - y0);
          return (
            <g key={i} className="group">
              <title>{d.detalle}</title>
              <rect x={left + i * slot} y={top} width={slot} height={H - top - bottom} className="fill-transparent" />
              {d.value !== 0 && (
                <rect
                  x={x}
                  y={Math.min(y0, y1)}
                  width={bw}
                  height={Math.max(1.5, h)}
                  rx={Math.min(4, bw / 2)}
                  className={`${d.value < 0 ? 'fill-brick' : 'fill-forest'} transition-opacity group-hover:opacity-70`}
                />
              )}
              {i % cada === 0 && (
                <text x={left + i * slot + slot / 2} y={H - 6} textAnchor="middle" className="fill-ink text-[11px] font-medium">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        <line x1={left} x2={W} y1={y(0)} y2={y(0)} className="stroke-ink" strokeWidth={1} />
      </svg>
      <figcaption className="sr-only">{titulo}</figcaption>
    </figure>
  );
}

/** Línea de una sola serie (ticket medio, stock…). */
export function GraficoLinea({
  data,
  titulo,
  formato = corto,
  ancho = 1100,
}: {
  data: Barra[];
  titulo: string;
  formato?: (n: number) => string;
  ancho?: number;
}) {
  const W = ancho;
  const H = 170;
  const top = 14;
  const bottom = 22;
  const left = 64;
  const vals = data.map((d) => d.value);
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals, 0);
  const span = max - min || 1;
  const step = data.length > 1 ? (W - left - 12) / (data.length - 1) : 0;
  const x = (i: number) => left + 6 + i * step;
  const y = (v: number) => top + ((max - v) / span) * (H - top - bottom);
  const cada = Math.ceil(data.length / 12);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={titulo}>
        <line x1={left} x2={W} y1={y(max)} y2={y(max)} className="stroke-beige" strokeWidth={1} />
        <line x1={left} x2={W} y1={y(min)} y2={y(min)} className="stroke-ink" strokeWidth={1} />
        <text x={left - 6} y={y(max) + 4} textAnchor="end" className="fill-ink text-[11px] font-medium">
          {formato(max)}
        </text>
        <text x={left - 6} y={y(min) + 4} textAnchor="end" className="fill-ink text-[11px] font-medium">
          {formato(min)}
        </text>
        <polyline
          points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ')}
          fill="none"
          className="stroke-forest"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {data.map((d, i) => (
          <g key={i} className="group">
            <title>{d.detalle}</title>
            <rect x={x(i) - Math.max(step, 12) / 2} y={top} width={Math.max(step, 12)} height={H - top - bottom} className="fill-transparent" />
            <circle cx={x(i)} cy={y(d.value)} r={data.length > 40 ? 0 : 4} className="fill-forest stroke-cream group-hover:r-[6px]" strokeWidth={2} />
            {i % cada === 0 && (
              <text x={x(i)} y={H - 6} textAnchor="middle" className="fill-ink text-[11px] font-medium">
                {d.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <figcaption className="sr-only">{titulo}</figcaption>
    </figure>
  );
}

/** Ranking con barras horizontales (canales, medios de pago, géneros…). */
export function Ranking<T extends { key: string; label: string }>({
  filas,
  valor,
  formato = $,
  extra,
}: {
  filas: T[];
  valor: (f: T) => number;
  formato?: (n: number) => string;
  extra?: (f: T) => ReactNode;
}) {
  filas = [...filas].sort((a, b) => valor(b) - valor(a));
  const vals = filas.map(valor);
  const total = vals.reduce((s, n) => s + n, 0) || 1;
  const max = Math.max(...vals, 1);
  return (
    <ul className="space-y-3">
      {filas.map((f, i) => (
        <li key={f.key}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px]">
            <span className="font-bold">{f.label}</span>
            <span className="font-medium">
              <strong>{formato(vals[i])}</strong> · {pct(vals[i] / total)}
              {extra && <span className="ml-2 text-[12px]">{extra(f)}</span>}
            </span>
          </div>
          <div className="mt-1 h-2.5 rounded-full bg-beige">
            <div className="h-2.5 rounded-full bg-forest" style={{ width: `${Math.max(1, (vals[i] / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-card border-2 border-dashed border-beige px-5 py-6 text-[14px] font-medium">{children}</p>;
}

export const tabla = 'w-full min-w-[640px] border-collapse text-left text-[13px] [&_td]:border-t-2 [&_td]:border-beige [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:pb-2 [&_th]:text-[11px] [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-wide';
