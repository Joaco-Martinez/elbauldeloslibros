import type { Metadata } from 'next';
import Link from 'next/link';
import { Clientes } from '@/components/admin/finanzas/numeros/Clientes';
import { Meta } from '@/components/admin/finanzas/numeros/Meta';
import { Publicidad } from '@/components/admin/finanzas/numeros/Publicidad';
import { Resumen } from '@/components/admin/finanzas/numeros/Resumen';
import { Stock } from '@/components/admin/finanzas/numeros/Stock';
import { Ventas } from '@/components/admin/finanzas/numeros/Ventas';
import { SIN_PERIODO, VISTAS, type Vista } from '@/components/admin/finanzas/numeros/vistas';
import { FinShell } from '@/components/admin/finanzas/Shell';
import { fechaCorta } from '@/components/admin/finanzas/ui';
import { hoy } from '@/lib/finanzas/datos';
import { cargarDatos, fotoStockDeHoy, mesAnterior, nombreMes, periodo, resumen } from '@/lib/finanzas/metricas';

export const metadata: Metadata = { title: 'Números', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ p?: string; v?: string }> };

const COMPONENTES = { resumen: Resumen, ventas: Ventas, publicidad: Publicidad, stock: Stock, clientes: Clientes, meta: Meta };

function opcionesDePeriodo() {
  const ym = hoy().slice(0, 7);
  const meses = [ym];
  for (let i = 0; i < 5; i++) meses.push(mesAnterior(meses[meses.length - 1]));
  const anio = hoy().slice(0, 4);
  return {
    principales: [
      { key: ym, label: 'Este mes' },
      { key: meses[1], label: 'Mes pasado' },
      { key: '7d', label: '7 días' },
      { key: '30d', label: '30 días' },
    ],
    otros: [
      { key: '90d', label: '90 días' },
      ...meses.slice(2).map((m) => ({ key: m, label: nombreMes(m) })),
      { key: anio, label: `Año ${anio}` },
      { key: String(+anio - 1), label: `Año ${+anio - 1}` },
    ],
  };
}

export default async function NumerosPage({ searchParams }: Props) {
  const { p: pParam, v: vParam } = await searchParams;
  const p = periodo(pParam ?? hoy().slice(0, 7));
  const vista: Vista = vParam && Object.hasOwn(VISTAS, vParam) ? (vParam as Vista) : 'resumen';
  await fotoStockDeHoy().catch(() => false);
  const datos = await cargarDatos();
  const r = resumen(datos, p);
  const prev = resumen(datos, p.anterior);
  const Contenido = COMPONENTES[vista];
  const { principales, otros } = opcionesDePeriodo();
  const elegidoOtro = otros.find((o) => o.key === p.key);
  const boton = (o: { key: string; label: string }) => (
    <Link
      key={o.key}
      href={`/admin/numeros?v=${vista}&p=${o.key}`}
      scroll={false}
      aria-current={o.key === p.key ? 'true' : undefined}
      className={`btn h-9 px-3.5 text-[13px] first-letter:uppercase ${o.key === p.key ? 'bg-mustard text-forest' : 'border-[1.5px] border-beige'}`}
    >
      {o.label}
    </Link>
  );

  return (
    <FinShell title="Números." current="numeros">
      <nav aria-label="Reportes" className="flex flex-wrap gap-x-1 border-b-2 border-beige">
        {(Object.entries(VISTAS) as [Vista, string][]).map(([key, label]) => (
          <Link
            key={key}
            href={`/admin/numeros?v=${key}&p=${p.key}`}
            scroll={false}
            aria-current={key === vista ? 'page' : undefined}
            className={`focus-ring shrink-0 whitespace-nowrap border-b-4 px-3 pb-2.5 pt-2 text-[15px] font-bold ${key === vista ? 'border-forest text-forest' : 'border-transparent hover:border-beige'}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {!SIN_PERIODO.includes(vista) && (
        <>
          <nav aria-label="Período" className="mt-4 flex flex-wrap items-start gap-2">
            {principales.map(boton)}
            <details className="group">
              <summary className={`btn h-9 cursor-pointer list-none px-3.5 text-[13px] ${elegidoOtro ? 'bg-mustard text-forest' : 'border-[1.5px] border-beige'}`}>
                {elegidoOtro ? elegidoOtro.label : 'Otro período'} ▾
              </summary>
              <div className="mt-2 flex flex-wrap gap-2">{otros.map(boton)}</div>
            </details>
          </nav>
          <p className="mt-3 text-[13px] font-medium">
            Del {fechaCorta(p.desde)} al {fechaCorta(p.hasta)}. Cuentan los pedidos de la web pagados y lo que cargás en el{' '}
            <Link href="/admin/ventas" className="font-bold underline underline-offset-2">
              libro de ventas
            </Link>
            .
          </p>
        </>
      )}

      {(!datos.ajustes.cargados || r.costoEstimado) && (
        <div className="mt-5 space-y-1 rounded-card bg-mustard px-5 py-4 text-[13px] font-bold text-forest">
          {!datos.ajustes.cargados && (
            <p>
              ⚠ Cargá la comisión de Mercado Pago en{' '}
              <Link href="/admin/numeros?v=meta#ajustes" className="underline underline-offset-2">
                Ajustes
              </Link>: mientras tanto la ganancia de las ventas con Mercado Pago aparece más alta de lo real.
            </p>
          )}
          {r.costoEstimado && (
            <p>
              ⚠ Algunos libros no tienen el costo cargado y se estima como precio con transferencia ÷ 1,7. Cargalos en{' '}
              <Link href="/admin/compras#costos" className="underline underline-offset-2">
                Compras → Costo por libro
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <Contenido datos={datos} p={p} r={r} prev={prev} />
    </FinShell>
  );
}
