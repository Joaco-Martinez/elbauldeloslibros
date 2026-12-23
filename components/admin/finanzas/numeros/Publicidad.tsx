import Link from 'next/link';
import { $, Bloque, GraficoBarras, Kpi, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { gananciaPorCanal } from '@/lib/finanzas/extras';
import { serie } from '@/lib/finanzas/metricas';
import type { VistaProps } from './vistas';

export function Publicidad({ datos, p, r, prev }: VistaProps) {
  const puntos = serie(datos, p);
  const porCanal = gananciaPorCanal(datos, p, r);
  const x = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });
  if (r.publicidad === 0) {
    return (
      <div className="mt-8">
        <Vacio>
          No hay publicidad cargada en este período. Cargala en{' '}
          <Link href="/admin/gastos" className="font-bold underline underline-offset-2">
            Gastos
          </Link>{' '}
          y acá ves cuánto vuelve por cada peso.
        </Vacio>
      </div>
    );
  }
  return (
    <>
      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Gastaste" value={$(r.publicidad)} actual={r.publicidad} anterior={prev.publicidad} menosEsMejor hint="Publicidad cargada en Gastos." />
        <Kpi
          tone={r.roasMinimo !== null && r.roasTienda! >= r.roasMinimo ? 'forest' : 'cream'}
          label="Volvió por cada $ 1"
          value={`$ ${x(r.roasTienda ?? 0)}`}
          hint={r.roasMinimo === null ? 'Todavía sin ventas de la tienda.' : `Necesitás $ ${x(r.roasMinimo)} para no perder, con tu margen de este período.`}
        />
        <Kpi
          label="Publicidad por venta"
          value={r.tienda.pedidos ? $(r.publicidad / r.tienda.pedidos) : '—'}
          hint={r.tienda.pedidos ? `Cada venta te dejó ${$(r.tienda.margen / r.tienda.pedidos)} de margen, antes de la publicidad.` : 'Todavía sin ventas de la tienda.'}
        />
      </div>
      <p className="mt-3 max-w-[75ch] text-[13px] font-medium leading-[1.5]">
        Es aproximado: cuenta todas las ventas sueltas y de sagas (sin mayoristas), hayan venido o no de un anuncio.
        {r.ventasPorAnuncio > 0 && ` Ventas que llegaron por un link de anuncio: ${$(r.ventasPorAnuncio)}.`}
      </p>

      <Bloque title={p.paso === 'mes' ? 'Gasto por mes' : 'Gasto por día'} hint="Pasá el mouse por cada barra para ver cuánto se vendió ese día.">
        <GraficoBarras
          titulo="Publicidad"
          alto={150}
          data={puntos.map((d) => ({ label: d.label, value: d.publicidad, detalle: `${d.label}: ${$(d.publicidad)} de publicidad · ${$(d.facturacion)} de ventas` }))}
        />
      </Bloque>

      <Bloque title="Por plataforma" hint="Ventas de los canales que trae cada plataforma: Instagram y Facebook para Meta.">
        <div className="overflow-x-auto">
          <table className={`${tabla}`}>
            <thead>
              <tr>
                <th>Plataforma</th>
                <th className="text-right">Gasto</th>
                <th className="text-right">Ventas del canal</th>
                <th className="text-right">ROAS</th>
              </tr>
            </thead>
            <tbody>
              {r.porPlataforma.map((pl) => (
                <tr key={pl.key}>
                  <td>{pl.label}</td>
                  <td className="text-right">{$(pl.gasto)}</td>
                  <td className="text-right">{$(pl.ventas)}</td>
                  <td className={`text-right font-bold ${pl.roas !== null && r.roasMinimo !== null && pl.roas < r.roasMinimo ? 'text-brick' : ''}`}>
                    {pl.roas === null ? '—' : pl.roas.toLocaleString('es-AR', { maximumFractionDigits: 1 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloque>
      <Bloque
        title="Ganancia real por canal"
        id="canales"
        hint="Lo que te dejó cada canal en el período: margen de los libros menos comisiones de Mercado Pago y la publicidad de su plataforma (la de Meta se reparte entre Instagram y Facebook según lo que vendió cada uno). No incluye envíos ni gastos fijos."
      >
        {porCanal.length === 0 ? (
          <Vacio>No hay ventas en este período.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className={tabla}>
              <thead>
                <tr>
                  <th>Canal</th>
                  <th className="text-right">Pedidos</th>
                  <th className="text-right">Facturación</th>
                  <th className="text-right">Margen libros</th>
                  <th className="text-right">Comisiones</th>
                  <th className="text-right">Publicidad</th>
                  <th className="text-right">Te dejó</th>
                  <th className="text-right">Costo por venta</th>
                </tr>
              </thead>
              <tbody>
                {porCanal.map((c) => (
                  <tr key={c.key}>
                    <td className="font-bold">{c.label}</td>
                    <td className="text-right">{c.pedidos}</td>
                    <td className="text-right">{$(c.facturacion)}</td>
                    <td className="text-right">{$(c.margen)}</td>
                    <td className="text-right">{c.comisiones ? $(-c.comisiones) : '—'}</td>
                    <td className="text-right">{c.publicidad ? $(-c.publicidad) : '—'}</td>
                    <td className={`text-right font-bold ${c.ganancia < 0 ? 'text-brick' : 'text-forest'}`}>{$(c.ganancia)}</td>
                    <td className="text-right">{c.costoPorVenta === null ? '—' : $(c.costoPorVenta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloque>
    </>
  );
}
