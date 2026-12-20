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
import { caja, carritos, clientes, compradosJuntos, cuandoSeVende, gananciaPorCanal, mesEnCurso, reponer } from '@/lib/finanzas/extras';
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
  const mes = mesEnCurso(datos);
  const [cj, aReponer, carts] = await Promise.all([caja(datos), reponer(datos, rot.libros), carritos(p)]);
  const porCanal = gananciaPorCanal(datos, p, r);
  const cli = clientes(datos, p);
  const juntos = compradosJuntos(datos);
  const momentos = cuandoSeVende(datos);
  const avance = mes.meta > 0 ? Math.min(1, Math.max(0, mes.gananciaNeta / mes.meta)) : 0;
  const esperado = mes.dia / mes.diasDelMes;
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

      <nav aria-label="Secciones" className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-bold">
        <span>Ir a:</span>
        {[
          ['mes', 'Mes en curso'],
          ['caja', 'Caja'],
          ['canales', 'Ganancia por canal'],
          ['reponer', 'Qué reponer'],
          ['clientes', 'Clientes'],
          ['carritos', 'Carritos'],
          ['juntos', 'Se compran juntos'],
          ['cuando', 'Cuándo se vende'],
          ['sin-rotar', 'Sin rotar'],
          ['ajustes', 'Ajustes'],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="underline underline-offset-2">
            {label}
          </a>
        ))}
      </nav>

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

      {/* ── Mes en curso ── */}
      <Bloque
        title={`${nombreMes(mes.ym)}: cómo venimos`}
        id="mes"
        hint="Siempre muestra el mes actual, sin importar el período elegido arriba. La proyección supone que seguís vendiendo al mismo ritmo que hasta hoy."
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-card border-2 border-beige bg-cream p-4 md:col-span-2">
            <p className="text-[12px] font-bold uppercase tracking-wide">Meta de ganancia neta del mes</p>
            {mes.meta > 0 ? (
              <>
                <p className="display mt-1 text-[1.9rem] leading-none">
                  {$(mes.gananciaNeta)} <span className="text-[1rem]">de {$(mes.meta)}</span>
                </p>
                <div
                  className="relative mt-3 h-4 overflow-hidden rounded-full bg-beige"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(avance * 100)}
                  aria-label="Avance de la meta"
                >
                  <div className={`h-full ${avance >= esperado ? 'bg-forest' : 'bg-mustard'}`} style={{ width: `${avance * 100}%` }} />
                  <div className="absolute top-0 h-full w-[2px] bg-ink" style={{ left: `${esperado * 100}%` }} title="Donde deberías estar hoy" />
                </div>
                <p className="mt-2 text-[13px] font-medium">
                  {pct(avance)} de la meta con el {pct(esperado)} del mes pasado (día {mes.dia} de {mes.diasDelMes}).{' '}
                  {mes.gananciaNeta >= mes.meta ? (
                    <strong className="text-forest">¡Meta cumplida!</strong>
                  ) : (
                    <>
                      Te faltan <strong>{$(mes.meta - mes.gananciaNeta)}</strong> de ganancia
                      {mes.diasDelMes > mes.dia && <> ({$((mes.meta - mes.gananciaNeta) / (mes.diasDelMes - mes.dia))} por día)</>}
                      {mes.librosParaMeta !== null && (
                        <>
                          : son unos <strong>{mes.librosParaMeta} libros</strong> más al margen de {$(mes.margenPorLibro)} c/u, o su equivalente en
                          ventas mayoristas
                        </>
                      )}
                      .
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[13px] font-medium">
                Poné una meta de ganancia neta en{' '}
                <a href="#ajustes" className="font-bold underline underline-offset-2">
                  Ajustes
                </a>{' '}
                y acá ves cuánto llevás y cuánto te falta por día.
              </p>
            )}
          </div>
          <Kpi
            label="Ganancia neta proyectada"
            value={$(mes.proyeccionNeta)}
            hint={`Facturación proyectada ${$(mes.proyeccion)} (${$(mes.dia ? mes.facturacion / mes.dia : 0)} por día).${mes.meta > 0 ? (mes.proyeccionNeta >= mes.meta ? ' A este ritmo llegás a la meta.' : ` A este ritmo te quedarías ${$(mes.meta - mes.proyeccionNeta)} abajo de la meta.`) : ''}`}
          />
          <div className="rounded-card border-2 border-beige bg-cream p-4 md:col-span-3">
            <p className="text-[12px] font-bold uppercase tracking-wide">Punto de equilibrio</p>
            {mes.librosEquilibrio === null ? (
              <p className="mt-2 text-[13px] font-medium">
                Cargá tus gastos fijos por mes en{' '}
                <a href="#ajustes" className="font-bold underline underline-offset-2">
                  Ajustes
                </a>{' '}
                (o en Gastos → Servicios) y acá ves cuántos libros tenés que vender para cubrirlos.
              </p>
            ) : (
              <>
                <p className="display mt-1 text-[1.6rem] leading-tight">
                  {mes.librosEquilibrio} libros por mes{' '}
                  <span className="text-[1rem]">
                    · llevás {mes.libros}
                    {mes.libros >= mes.librosEquilibrio ? ' ✓ cubiertos' : `, faltan ${mes.librosEquilibrio - mes.libros}`} (sin mayoristas)
                  </span>
                </p>
                <p className="mt-2 text-[13px] font-medium">
                  Gastos fijos {$(mes.gastosFijos)}
                  {mes.fijosDe === 'servicios' ? ' (lo cargado este mes en Servicios)' : ''} ÷ {$(mes.margenPorLibro)} que te queda en
                  promedio por libro (últimos 90 días, sin mayoristas). La publicidad y los envíos van aparte.
                </p>
                <p className="mt-1 text-[13px] font-bold">
                  Con el margen del mes, mayoristas incluidos ({$(mes.margenMes)}), cubriste el{' '}
                  {pct(mes.gastosFijos ? Math.min(1, Math.max(0, mes.margenMes / mes.gastosFijos)) : 0)} de los gastos fijos.
                </p>
              </>
            )}
          </div>
        </div>
      </Bloque>

      {/* ── Caja ── */}
      <Bloque
        title="Caja: lo que entra y lo que debés"
        id="caja"
        hint="Plata que todavía no es tuya del todo: pedidos sin pagar, compras a proveedores sin recibir y regalos que tus clientes pueden canjear."
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Kpi
            label="Por cobrar"
            value={$(cj.porCobrar.total)}
            hint={
              cj.porCobrar.pedidos
                ? `${cj.porCobrar.pedidos} pedido(s) esperando el pago: ${$(cj.porCobrar.transferencia)} por transferencia y ${$(cj.porCobrar.mercadopago)} por Mercado Pago. Si no pagan en 24 h se cancelan solos.`
                : 'No hay pedidos esperando el pago.'
            }
          />
          <Kpi
            label="Compras sin recibir"
            value={$(cj.comprasSinRecibir.total)}
            hint={cj.comprasSinRecibir.pedidos ? `${cj.comprasSinRecibir.pedidos} pedido(s) a proveedores todavía sin llegar.` : 'Nada pendiente con proveedores.'}
          />
          <Kpi
            tone={cj.regalos.disponible > 0 ? 'forest' : 'cream'}
            label="Regalos por canjear"
            value={$(cj.regalos.disponible)}
            hint={
              cj.regalos.acreditado
                ? `${cj.regalos.clientes} cliente(s) pueden usarlos como descuento hasta el 31/3. Acreditados ${$(cj.regalos.acreditado)}, ya canjeados ${$(cj.regalos.canjeado)}${cj.regalos.pendiente ? `, ${$(cj.regalos.pendiente)} más si pagan los pedidos pendientes` : ''}.`
                : 'Todavía no hay regalos acreditados.'
            }
          />
        </div>
      </Bloque>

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

      {/* ── Qué reponer ── */}
      <Bloque
        title="Qué reponer"
        id="reponer"
        hint="Libros que se vendieron en los últimos 90 días y se quedaron sin stock, o que al ritmo actual se acaban en menos de 3 semanas. Arriba, los que más se venden. Sin mayoristas (esos los despacha el proveedor)."
      >
        {aReponer.length === 0 ? (
          <Vacio>Nada urgente: todo lo que se viene vendiendo tiene stock.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className={tabla}>
              <thead>
                <tr>
                  <th>Libro</th>
                  <th className="text-right">Stock</th>
                  <th className="text-right">Vendidos 30 d</th>
                  <th className="text-right">Vendidos 90 d</th>
                  <th className="text-right">Te deja c/u</th>
                  <th className="text-right">Última venta</th>
                </tr>
              </thead>
              <tbody>
                {aReponer.map((l) => (
                  <tr key={l.id}>
                    <td className="font-bold">
                      <span className={`mr-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${l.stock === 0 ? 'bg-brick text-cream' : 'bg-mustard text-forest'}`}>
                        {l.stock === 0 ? 'Agotado' : `Quedan ${l.cobertura} d`}
                      </span>
                      {l.title}
                    </td>
                    <td className="text-right">{l.stock}</td>
                    <td className="text-right">{l.vendidos30}</td>
                    <td className="text-right">{l.vendidos90}</td>
                    <td className="text-right">{$(l.margenUnidad)}</td>
                    <td className="text-right">{fechaCorta(l.ultimaVenta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[13px] font-medium">
          Para cargar lo que pedís al proveedor:{' '}
          <Link href="/admin/compras" className="font-bold underline underline-offset-2">
            Compras →
          </Link>
        </p>
      </Bloque>

      {/* ── Clientes ── */}
      <Bloque
        title="Clientes que vuelven"
        id="clientes"
        hint="Se reconoce al mismo cliente por su email en la web y por el nombre o @usuario que cargás en las ventas a mano (escribilo siempre igual). Cuenta toda la historia, sin mayoristas. La promo de regalos busca justamente que vuelvan."
      >
        {cli.total === 0 ? (
          <Vacio>Todavía no hay clientes identificados.</Vacio>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi label="Clientes" value={String(cli.total)} hint={`${cli.recurrentes} compraron 2 veces o más.`} />
              <Kpi label="Vuelven a comprar" value={pct(cli.tasa)} hint={`Traen el ${pct(cli.facturacionRecurrentes)} de la facturación.`} />
              <Kpi label="Valor por cliente" value={$(cli.valorPorCliente)} hint="Lo que gastó en promedio cada cliente, sumando todas sus compras." />
              <Kpi
                label="En este período"
                value={`${cli.enPeriodo.nuevos + cli.enPeriodo.volvieron}`}
                hint={`${cli.enPeriodo.nuevos} nuevos y ${cli.enPeriodo.volvieron} que ya habían comprado antes.`}
              />
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className={tabla}>
                <thead>
                  <tr>
                    <th>Mejores clientes</th>
                    <th className="text-right">Compras</th>
                    <th className="text-right">Gastó en total</th>
                    <th className="text-right">Primera</th>
                    <th className="text-right">Última</th>
                  </tr>
                </thead>
                <tbody>
                  {cli.top.map((c) => (
                    <tr key={c.key}>
                      <td className="font-bold">{c.nombre}</td>
                      <td className="text-right">{c.pedidos}</td>
                      <td className="text-right">{$(c.total)}</td>
                      <td className="text-right">{fechaCorta(c.primera)}</td>
                      <td className="text-right">{fechaCorta(c.ultima)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Bloque>

      {/* ── Carritos ── */}
      <Bloque
        title="Carritos abandonados"
        id="carritos"
        hint="Personas que completaron su email o celular en el checkout de la web y no terminaron el pedido, en el período elegido. Los carritos se borran a los 30 días o cuando esa persona compra, así que los períodos viejos aparecen vacíos."
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Abandonados" value={String(carts.abandonados)} hint={`${carts.contactados} ya contactados.`} />
          <Kpi label="Plata que quedó en el camino" value={$(carts.valor)} hint="A precio de lista, sin envío." />
          <Kpi label="Pedidos en la web" value={String(carts.pedidosWeb)} hint="Pedidos hechos en el período (pagados o no)." />
          <Kpi
            label="Terminan el checkout"
            value={carts.conversionCheckout === null ? '—' : pct(carts.conversionCheckout)}
            hint="De cada 100 que cargaron sus datos, cuántos hicieron el pedido."
          />
        </div>
        {carts.libros.length > 0 && (
          <p className="mt-4 text-[13px] font-medium">
            Lo que más quedó en carritos: {carts.libros.map((l) => `${l.title} (${l.veces})`).join(', ')}.{' '}
            <Link href="/admin/carritos" className="font-bold underline underline-offset-2">
              Escribirles →
            </Link>
          </p>
        )}
      </Bloque>

      {/* ── Se compran juntos ── */}
      <Bloque
        title="Libros que se compran juntos"
        id="juntos"
        hint="Pares de libros que aparecen en la misma compra (toda la historia, sin mayoristas). Sirven para armar combos, ordenar las secciones de la web y que el bot recomiende el segundo libro."
      >
        {juntos.length === 0 ? (
          <Vacio>Todavía no hay compras con más de un libro.</Vacio>
        ) : (
          <ul className="space-y-1.5 text-[14px]">
            {juntos.map((par) => (
              <li key={`${par.a}|${par.b}`}>
                <strong>{par.a}</strong> + <strong>{par.b}</strong>{' '}
                <span className="text-[12px] font-medium">· {par.veces === 1 ? '1 vez' : `${par.veces} veces`}</span>
              </li>
            ))}
          </ul>
        )}
      </Bloque>

      {/* ── Cuándo se vende ── */}
      <Bloque
        title="Cuándo se vende"
        id="cuando"
        hint={`Últimos 90 días (desde el ${fechaCorta(momentos.desde)}). Por día de la semana cuentan todas las ventas (menos mayoristas); por hora, solo los pedidos de la web (${momentos.pedidosConHora}), porque en las ventas a mano no se guarda la hora. Sirve para elegir cuándo publicar y cuándo poner la pauta.`}
      >
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-[13px] font-bold">Facturación por día de la semana</p>
            <GraficoBarras
              titulo="Facturación por día de la semana"
              ancho={600}
              data={momentos.porDia.map((d) => ({ label: d.label.slice(0, 3), value: d.facturacion, detalle: `${d.label}: ${$(d.facturacion)} · ${d.pedidos} venta(s)` }))}
            />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-bold">Facturación por hora (pedidos de la web)</p>
            {momentos.pedidosConHora === 0 ? (
              <Vacio>Todavía no hay pedidos de la web en estos 90 días.</Vacio>
            ) : (
              <GraficoBarras
                titulo="Facturación por hora"
                ancho={600}
                data={momentos.porHora.map((h) => ({ label: h.label, value: h.facturacion, detalle: `${h.label}: ${$(h.facturacion)} · ${h.pedidos} pedido(s)` }))}
              />
            )}
          </div>
        </div>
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
          <Campo label="Meta de ganancia neta del mes ($)">
            <input name="metaMensual" className={finInput} inputMode="numeric" defaultValue={datos.ajustes.metaMensual || ''} placeholder="Ej.: 1000000" />
            <span className="mt-1 block text-[12px] font-medium">Para la barra de avance de &quot;cómo venimos&quot;. Vacío = sin meta.</span>
          </Campo>
          <Campo label="Gastos fijos por mes ($)">
            <input name="gastosFijos" className={finInput} inputMode="numeric" defaultValue={datos.ajustes.gastosFijos || ''} placeholder="Ej.: 70000" />
            <span className="mt-1 block text-[12px] font-medium">Web, bot, Claude y otras apps. Vacío = se usa lo cargado en Gastos → Servicios del mes.</span>
          </Campo>
        </FinForm>
      </Bloque>
    </FinShell>
  );
}
