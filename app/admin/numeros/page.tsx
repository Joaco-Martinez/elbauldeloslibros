import type { Metadata } from 'next';
import Link from 'next/link';
import { guardarAjustes } from '@/app/admin/numeros/actions';
import { FinForm } from '@/components/admin/finanzas/FinForm';
import { FinShell } from '@/components/admin/finanzas/Shell';
import {
  $,
  Bloque,
  Campo,
  corto,
  fechaCorta,
  finInput,
  GraficoBarras,
  GraficoLinea,
  Kpi,
  pct,
  Ranking,
  tabla,
  Vacio,
} from '@/components/admin/finanzas/ui';
import { CATEGORIAS_GASTO, hoy, type CategoriaGasto } from '@/lib/finanzas/datos';
import {
  cargarDatos,
  evolucionStock,
  fotoStockDeHoy,
  mesAnterior,
  nombreMes,
  periodo,
  resumen,
  rotacion,
  serie,
  ultimosMeses,
} from '@/lib/finanzas/metricas';

export const metadata: Metadata = { title: 'Números', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ p?: string }> };

function opcionesDePeriodo() {
  const ym = hoy().slice(0, 7);
  const meses = [ym];
  for (let i = 0; i < 5; i++) meses.push(mesAnterior(meses[meses.length - 1]));
  const anio = hoy().slice(0, 4);
  return [
    { key: '7d', label: '7 días' },
    { key: '30d', label: '30 días' },
    { key: '90d', label: '90 días' },
    ...meses.map((m) => ({ key: m, label: nombreMes(m) })),
    { key: anio, label: `Año ${anio}` },
    { key: String(+anio - 1), label: `Año ${+anio - 1}` },
  ];
}

export default async function NumerosPage({ searchParams }: Props) {
  const { p: pParam } = await searchParams;
  const p = periodo(pParam ?? hoy().slice(0, 7));
  await fotoStockDeHoy().catch(() => false);
  const datos = await cargarDatos();
  const r = resumen(datos, p);
  const prev = resumen(datos, p.anterior);
  const puntos = serie(datos, p);
  const meses = ultimosMeses(datos);
  const [rot, stockHist] = await Promise.all([rotacion(datos), evolucionStock(datos, 90)]);
  const pendientes = datos.compras.filter((c) => c.estado === 'pedido');
  const margenPct = r.ingresoLibros ? r.margenBruto / r.ingresoLibros : 0;
  const quietos = rot.libros.filter((l) => l.diasSinVender === null || l.diasSinVender >= 45);
  const capitalQuieto = quietos.reduce((s, l) => s + l.capital, 0);

  const estado: { label: string; actual: number; anterior: number; signo: '+' | '−' | '='; hint?: string }[] = [
    { label: 'Venta de libros (ya con descuentos)', actual: r.ingresoLibros, anterior: prev.ingresoLibros, signo: '+' },
    { label: 'Costo de los libros vendidos', actual: r.costoLibros, anterior: prev.costoLibros, signo: '−' },
    { label: 'Margen bruto', actual: r.margenBruto, anterior: prev.margenBruto, signo: '=' },
    { label: 'Envíos cobrados a clientes', actual: r.envioCobrado, anterior: prev.envioCobrado, signo: '+' },
    ...(Object.keys(CATEGORIAS_GASTO) as CategoriaGasto[]).map((k) => ({
      label:
        k === 'comisiones'
          ? 'Comisiones (Mercado Pago y bancos)'
          : k === 'fletes'
            ? 'Envíos y fletes (incluye flete de compras)'
            : k === 'packaging' && datos.ajustes.packagingPorPedido
              ? 'Packaging (incluye el fijo por pedido)'
              : CATEGORIAS_GASTO[k],
      actual: r.gastos[k],
      anterior: prev.gastos[k],
      signo: '−' as const,
    })),
    { label: 'Ganancia neta', actual: r.gananciaNeta, anterior: prev.gananciaNeta, signo: '=' },
  ];

  return (
    <FinShell title="Números." current="numeros">
      <nav aria-label="Período" className="flex flex-wrap gap-2">
        {opcionesDePeriodo().map((o) => (
          <Link
            key={o.key}
            href={`/admin/numeros?p=${o.key}`}
            aria-current={o.key === p.key ? 'page' : undefined}
            className={`btn h-9 px-3.5 text-[13px] capitalize ${o.key === p.key ? 'bg-forest text-cream' : 'border-[1.5px] border-ink'}`}
          >
            {o.label}
          </Link>
        ))}
      </nav>
      <p className="mt-3 text-[13px] font-medium">
        Mostrando <strong className="capitalize">{p.label}</strong> ({fechaCorta(p.desde)} al {fechaCorta(p.hasta)}), comparado con{' '}
        {fechaCorta(p.anterior.desde)} al {fechaCorta(p.anterior.hasta)}. Cuentan los pedidos pagados (no los que esperan pago ni los
        cancelados) y las ventas que cargás en el{' '}
        <Link href="/admin/ventas" className="font-bold underline underline-offset-2">
          libro de ventas
        </Link>
        .
      </p>

      {(!datos.ajustes.cargados || r.costoEstimado) && (
        <div className="mt-5 space-y-1 rounded-card bg-mustard px-5 py-4 text-[13px] font-bold text-forest">
          {!datos.ajustes.cargados && (
            <p>
              ⚠ Cargá la comisión de Mercado Pago en{' '}
              <a href="#ajustes" className="underline underline-offset-2">
                Ajustes
              </a>{' '}
              (abajo de todo): mientras tanto la ganancia de las ventas con Mercado Pago aparece más alta de lo real.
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

      {/* ── Lo principal ── */}
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi tone="forest" label="Ganancia neta" value={$(r.gananciaNeta)} actual={r.gananciaNeta} anterior={prev.gananciaNeta} hint="Lo que queda después de todo." />
        <Kpi label="Facturación" value={$(r.facturacion)} actual={r.facturacion} anterior={prev.facturacion} hint="Todo lo que pagaron los clientes, con envío." />
        <Kpi
          label="Margen bruto"
          value={$(r.margenBruto)}
          actual={r.margenBruto}
          anterior={prev.margenBruto}
          hint={`${pct(margenPct)} de lo que entra por libros.`}
        />
        <Kpi label="Pedidos" value={String(r.pedidos)} actual={r.pedidos} anterior={prev.pedidos} hint={`${r.libros} libros vendidos.`} />
        <Kpi
          label="Ticket medio"
          value={$(r.ticketMedio)}
          actual={r.ticketMedio}
          anterior={prev.ticketMedio}
          hint={`${r.librosPorPedido.toLocaleString('es-AR', { maximumFractionDigits: 1 })} libros por pedido.`}
        />
        <Kpi
          label="Publicidad"
          value={$(r.publicidad)}
          actual={r.publicidad}
          anterior={prev.publicidad}
          menosEsMejor
          hint={r.roas !== null ? `ROAS ${r.roas.toLocaleString('es-AR', { maximumFractionDigits: 1 })}: cada $ 1 trajo ${$(r.roas)} de ventas.` : 'Cargá lo que pautaste en Gastos.'}
        />
        <Kpi
          label="Envíos y fletes"
          value={$(r.gastos.fletes)}
          actual={r.gastos.fletes}
          anterior={prev.gastos.fletes}
          menosEsMejor
          hint={`Cobraste ${$(r.envioCobrado)} de envío: ${r.envioCobrado - r.gastos.fletes >= 0 ? 'ganaste' : 'pusiste'} ${$(Math.abs(r.envioCobrado - r.gastos.fletes))}.`}
        />
        <Kpi label="Stock a costo" value={$(rot.capital)} hint={`${rot.unidades} libros en el depósito. ${$(capitalQuieto)} parados hace 45+ días.`} />
      </div>

      {/* ── Estado de resultados ── */}
      <Bloque title="De dónde sale la ganancia" hint="El resultado del período, línea por línea. Las compras de libros no son gasto: su costo se cuenta recién cuando vendés cada libro.">
        <div className="overflow-x-auto">
          <table className={tabla}>
            <thead>
              <tr>
                <th>Concepto</th>
                <th className="text-right">Este período</th>
                <th className="text-right">Anterior</th>
              </tr>
            </thead>
            <tbody>
              {estado
                .filter((e) => e.signo === '=' || e.actual || e.anterior)
                .map((e) => (
                  <tr key={e.label} className={e.signo === '=' ? 'bg-beige/40 font-bold' : ''}>
                    <td>
                      <span className="mr-2 inline-block w-3 text-center">{e.signo === '=' ? '=' : e.signo}</span>
                      {e.label}
                    </td>
                    <td className={`text-right ${e.signo === '=' && e.actual < 0 ? 'text-brick' : ''}`}>{$(e.actual)}</td>
                    <td className="text-right opacity-80">{$(e.anterior)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Bloque>

      <Bloque title={p.paso === 'mes' ? 'Ventas por mes' : 'Ventas por día'} hint="Pasá el mouse por cada barra para ver el detalle.">
        {r.pedidos === 0 ? (
          <Vacio>No hay ventas en este período.</Vacio>
        ) : (
          <>
            <p className="mb-2 text-[13px] font-bold">Facturación</p>
            <GraficoBarras
              titulo="Facturación"
              data={puntos.map((d) => ({
                label: d.label,
                value: d.facturacion,
                detalle: `${d.label}: ${$(d.facturacion)} · ${d.pedidos} pedido(s) · margen bruto ${$(d.margenBruto)}`,
              }))}
            />
            <p className="mb-2 mt-6 text-[13px] font-bold">Ganancia neta (los gastos cuentan el día de su fecha)</p>
            <GraficoBarras
              titulo="Ganancia neta"
              alto={150}
              data={puntos.map((d) => ({ label: d.label, value: d.gananciaNeta, detalle: `${d.label}: ganancia neta ${$(d.gananciaNeta)}` }))}
            />
          </>
        )}
      </Bloque>

      <Bloque title="Los últimos 12 meses" hint="Cómo vienen evolucionando las ventas, la ganancia y el ticket medio.">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-[13px] font-bold">Facturación por mes</p>
            <GraficoBarras
              titulo="Facturación por mes"
              ancho={600}
              data={meses.map((m) => ({ label: m.label, value: m.facturacion, detalle: `${m.label}: ${$(m.facturacion)} · ${m.pedidos} pedidos` }))}
            />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-bold">Ganancia neta por mes</p>
            <GraficoBarras
              titulo="Ganancia neta por mes"
              ancho={600}
              data={meses.map((m) => ({ label: m.label, value: m.gananciaNeta, detalle: `${m.label}: ${$(m.gananciaNeta)}` }))}
            />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-bold">Ticket medio por mes</p>
            <GraficoLinea
              titulo="Ticket medio por mes"
              ancho={600}
              data={meses.filter((m) => m.pedidos > 0).map((m) => ({ label: m.label, value: Math.round(m.ticketMedio), detalle: `${m.label}: ticket medio ${$(m.ticketMedio)}` }))}
            />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-bold">Pedidos por mes</p>
            <GraficoBarras
              titulo="Pedidos por mes"
              ancho={600}
              data={meses.map((m) => ({ label: m.label, value: m.pedidos, detalle: `${m.label}: ${m.pedidos} pedidos` }))}
            />
          </div>
        </div>
      </Bloque>

      {/* ── Canales ── */}
      <Bloque
        title="Por qué canal vendemos"
        hint={
          <>
            Los pedidos de la web se asignan solos según el link por el que entró el cliente (los links con <code>utm_source</code> o la
            página de la que venía). Si alguien entró escribiendo la dirección, figura como &quot;Web directa&quot;; lo podés corregir
            en el libro de ventas. Las ventas cargadas a mano usan el canal que elegiste.
          </>
        }
      >
        {r.porCanal.length === 0 ? (
          <Vacio>No hay ventas en este período.</Vacio>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
            <Ranking
              filas={r.porCanal}
              valor={(f) => f.facturacion}
              extra={(f) => `${f.pedidos} ped. · ticket ${$(f.facturacion / f.pedidos)} · margen ${$(f.margen)}`}
            />
            <div>
              <p className="text-[13px] font-bold">ROAS por plataforma de anuncios</p>
              {r.porPlataforma.length === 0 ? (
                <p className="mt-2 text-[13px] font-medium">
                  Cargá lo que gastás en anuncios en{' '}
                  <Link href="/admin/gastos" className="font-bold underline underline-offset-2">
                    Gastos
                  </Link>{' '}
                  (categoría Publicidad) y acá ves cuánto vende cada peso invertido.
                </p>
              ) : (
                <table className={`${tabla} mt-2 !min-w-0`}>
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
                        <td className={`text-right font-bold ${pl.roas !== null && pl.roas < 3 ? 'text-brick' : ''}`}>
                          {pl.roas === null ? '—' : pl.roas.toLocaleString('es-AR', { maximumFractionDigits: 1 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="mt-3 text-[12px] font-medium leading-[1.5]">
                ROAS = ventas ÷ gasto en anuncios. Es aproximado: cuenta todas las ventas del canal (por ejemplo, todo Instagram para
                Meta), no solo las que vinieron del anuncio. Con tu margen, por debajo de 3 el anuncio probablemente no se paga
                solo. {r.ventasPorAnuncio > 0 && `Ventas que llegaron por un link de anuncio: ${$(r.ventasPorAnuncio)}.`}
              </p>
            </div>
          </div>
        )}
      </Bloque>

      {r.pedidos > 0 && (
        <div className="mt-12 grid gap-10 lg:grid-cols-3">
          <div>
            <h3 className="display text-[1.4rem] text-rust">Medio de pago</h3>
            <div className="mt-4">
              <Ranking filas={r.porPago} valor={(f) => f.facturacion} extra={(f) => `${f.pedidos} ped.`} />
            </div>
          </div>
          <div>
            <h3 className="display text-[1.4rem] text-rust">Géneros</h3>
            <div className="mt-4">
              <Ranking filas={r.porGenero} valor={(f) => f.libros} formato={(n) => `${n} libros`} />
            </div>
          </div>
          <div>
            <h3 className="display text-[1.4rem] text-rust">Provincias</h3>
            <div className="mt-4">
              {r.porProvincia.length ? (
                <Ranking filas={r.porProvincia.slice(0, 8)} valor={(f) => f.pedidos} formato={(n) => `${n} ped.`} />
              ) : (
                <p className="text-[13px] font-medium">Solo en pedidos de la web.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <Bloque title="Libros más vendidos" hint="En el período elegido. El margen es lo que te queda de cada libro después de su costo.">
        {r.porLibro.length === 0 ? (
          <Vacio>No hay ventas en este período.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className={tabla}>
              <thead>
                <tr>
                  <th>Libro</th>
                  <th className="text-right">Unidades</th>
                  <th className="text-right">Ingresos</th>
                  <th className="text-right">Margen</th>
                  <th className="text-right">Margen %</th>
                </tr>
              </thead>
              <tbody>
                {r.porLibro.slice(0, 20).map((l) => (
                  <tr key={l.id}>
                    <td className="font-bold">{l.label}</td>
                    <td className="text-right">{l.libros}</td>
                    <td className="text-right">{$(l.facturacion)}</td>
                    <td className="text-right">{$(l.margen)}</td>
                    <td className="text-right">{l.facturacion ? pct(l.margen / l.facturacion) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloque>

      {/* ── Stock ── */}
      <Bloque
        title="Libros sin rotar"
        id="sin-rotar"
        hint="Libros con stock ordenados por cuántos días llevan sin venderse. La cobertura es para cuántos días te alcanza el stock al ritmo de los últimos 90 días. Lo que está parado hace mucho conviene empujarlo (historia, combo, descuento) antes de volver a comprar."
      >
        {rot.libros.length === 0 ? (
          <Vacio>No hay libros con stock cargado.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className={tabla}>
              <thead>
                <tr>
                  <th>Libro</th>
                  <th className="text-right">Stock</th>
                  <th className="text-right">Plata parada</th>
                  <th className="text-right">Vendidos 30 d</th>
                  <th className="text-right">Vendidos 90 d</th>
                  <th className="text-right">Última venta</th>
                  <th className="text-right">Cobertura</th>
                </tr>
              </thead>
              <tbody>
                {rot.libros.map((l) => {
                  const alerta = l.diasSinVender === null || l.diasSinVender >= 45;
                  return (
                    <tr key={l.id}>
                      <td className="font-bold">
                        {alerta && (
                          <span className="mr-2 rounded-full bg-brick px-2 py-0.5 text-[10px] font-bold uppercase text-cream">Quieto</span>
                        )}
                        {l.title}
                      </td>
                      <td className="text-right">{l.stock}</td>
                      <td className="text-right">{$(l.capital)}</td>
                      <td className="text-right">{l.vendidos30}</td>
                      <td className="text-right">{l.vendidos90}</td>
                      <td className="text-right">
                        {l.ultimaVenta ? `hace ${l.diasSinVender} d` : <span className="opacity-70">nunca</span>}
                      </td>
                      <td className="text-right">{l.cobertura === null ? '—' : l.cobertura > 365 ? '+1 año' : `${l.cobertura} d`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Bloque>

      <Bloque
        title="Cómo evoluciona el stock"
        hint="Libros en el depósito día por día, valorizados a costo (últimos 90 días). Desde hoy se guarda una foto real por día; los días anteriores se reconstruyen con las ventas y compras cargadas, así que no incluyen los ajustes que hiciste a mano en Stock."
      >
        {stockHist.length < 2 ? (
          <Vacio>Todavía no hay movimientos para mostrar.</Vacio>
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[13px] font-bold">Unidades en stock</p>
              <GraficoLinea
                titulo="Unidades en stock"
                ancho={600}
                formato={(n) => String(Math.round(n))}
                data={stockHist.map((s) => ({ label: fechaCorta(s.fecha).slice(0, -3), value: s.unidades, detalle: `${fechaCorta(s.fecha)}: ${s.unidades} libros` }))}
              />
            </div>
            <div>
              <p className="mb-2 text-[13px] font-bold">Stock valorizado a costo</p>
              <GraficoLinea
                titulo="Stock valorizado"
                ancho={600}
                formato={corto}
                data={stockHist.map((s) => ({ label: fechaCorta(s.fecha).slice(0, -3), value: s.capital, detalle: `${fechaCorta(s.fecha)}: ${$(s.capital)}` }))}
              />
            </div>
          </div>
        )}
        {pendientes.length > 0 && (
          <p className="mt-5 rounded-card bg-beige px-5 py-4 text-[13px] font-bold">
            Tenés {pendientes.length} pedido(s) a proveedores sin recibir por{' '}
            {$(pendientes.reduce((s, c) => s + c.lineas.reduce((a, l) => a + l.qty * l.unitCost, 0), 0))}.{' '}
            <Link href="/admin/compras" className="underline underline-offset-2">
              Ver compras →
            </Link>
          </p>
        )}
      </Bloque>

      <Bloque title="Ajustes" id="ajustes" hint="Se usan para calcular la ganancia. Cambiarlos recalcula todos los períodos.">
        <FinForm action={guardarAjustes} submit="Guardar ajustes" resetOnOk={false} className="grid max-w-[640px] gap-4 sm:grid-cols-2">
          <Campo label="Comisión de Mercado Pago (%)">
            <input name="comisionMP" className={finInput} inputMode="decimal" defaultValue={datos.ajustes.comisionMP || ''} placeholder="Ej.: 7,6" />
            <span className="mt-1 block text-[12px] font-medium">Fijate en tu cuenta de Mercado Pago cuánto te descuenta por venta, con IVA.</span>
          </Campo>
          <Campo label="Packaging por pedido de la web ($)">
            <input name="packaging" className={finInput} inputMode="numeric" defaultValue={datos.ajustes.packagingPorPedido || ''} placeholder="Ej.: 600" />
            <span className="mt-1 block text-[12px] font-medium">Caja, cinta y etiqueta. Dejalo vacío si lo cargás como gasto.</span>
          </Campo>
        </FinForm>
      </Bloque>
    </FinShell>
  );
}
