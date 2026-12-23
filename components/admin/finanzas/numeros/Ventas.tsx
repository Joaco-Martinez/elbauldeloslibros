import { $, Bloque, fechaCorta, GraficoBarras, GraficoLinea, pct, Ranking, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { compradosJuntos, cuandoSeVende } from '@/lib/finanzas/extras';
import { serie, ultimosMeses } from '@/lib/finanzas/metricas';
import type { VistaProps } from './vistas';

export function Ventas({ datos, p, r }: VistaProps) {
  const puntos = serie(datos, p);
  const meses = ultimosMeses(datos);
  const juntos = compradosJuntos(datos);
  const momentos = cuandoSeVende(datos);
  return (
    <>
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
          <Ranking
            filas={r.porCanal}
            valor={(f) => f.facturacion}
            extra={(f) => `${f.pedidos} ped. · ticket ${$(f.facturacion / f.pedidos)} · margen ${$(f.margen)}`}
          />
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
    </>
  );
}
