import type { Metadata } from 'next';
import Link from 'next/link';
import { borrarVenta, cambiarCanalPedido, corregirPreciosVenta, crearSaga, crearVenta, crearVentaMayorista, marcarSaga } from '@/app/admin/numeros/actions';
import { ConfirmButton } from '@/components/admin/ConfirmButton';
import { FinForm } from '@/components/admin/finanzas/FinForm';
import { LineasEditor } from '@/components/admin/finanzas/LineasEditor';
import { LinkOpinion } from '@/components/admin/finanzas/LinkOpinion';
import { SumarRegalos } from '@/components/admin/finanzas/SumarRegalos';
import { FinShell } from '@/components/admin/finanzas/Shell';
import { $, Campo, fechaCorta, finInput, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { books, fullTitle } from '@/data/books';
import { isNavidad } from '@/lib/navidad';
import { CANALES } from '@/lib/canales';
import { hoy, PAGOS, SAGAS_VENTA } from '@/lib/finanzas/datos';
import { cargarDatos, mesAnterior, nombreMes, periodo, resumen } from '@/lib/finanzas/metricas';
import { regaloDeVenta } from '@/lib/regalosVenta';
import { getStockMap } from '@/lib/stock';

export const metadata: Metadata = { title: 'Libro de ventas', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ p?: string }> };

export default async function VentasPage({ searchParams }: Props) {
  const { p: pParam } = await searchParams;
  const p = periodo(pParam ?? hoy().slice(0, 7));
  const [datos, stock] = await Promise.all([cargarDatos(), getStockMap()]);
  const ventas = datos.ventas.filter((v) => v.fecha >= p.desde && v.fecha <= p.hasta);
  const r = resumen(datos, p);
  const meses = [hoy().slice(0, 7)];
  for (let i = 0; i < 11; i++) meses.push(mesAnterior(meses[meses.length - 1]));
  // En la promo de Navidad el precio de la web es uno solo (el regalo no se descuenta de lo cobrado).
  const navidad = isNavidad();
  const libros = [...books]
    .sort((a, b) => a.title.localeCompare(b.title, 'es'))
    .map((b) => ({ id: b.id, title: `${fullTitle(b)}${typeof stock[b.id] === 'number' ? ` · ${stock[b.id]} en stock` : ''}`, sugerido: navidad ? b.price : b.precioTransferencia }));

  const canalesDeVenta = Object.entries(CANALES).filter(([k]) => k !== 'directo' && k !== 'mayorista');

  return (
    <FinShell title="Libro de ventas." current="ventas">
      <p className="max-w-[75ch] text-[13px] font-medium leading-[1.5]">
        Todas las ventas juntas: los pedidos de la web (se cargan solos cuando se confirma el pago) y las que cerrás por Instagram,
        WhatsApp, en persona o en una feria, que cargás acá abajo. Con todo esto se calculan los{' '}
        <Link href="/admin/numeros" className="font-bold underline underline-offset-2">
          Números
        </Link>
        .
      </p>

      <details className="mt-6 rounded-card border-2 border-forest bg-cream p-5" open>
        <summary className="cursor-pointer text-[15px] font-bold">+ Cargar una venta por fuera de la web</summary>
        <FinForm action={crearVenta} submit="Guardar venta" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo label="Fecha">
            <input name="fecha" type="date" defaultValue={hoy()} className={finInput} required />
          </Campo>
          <Campo label="Canal">
            <select name="canal" className={finInput} defaultValue="instagram">
              {canalesDeVenta.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Cómo pagó">
            <select name="pago" className={finInput} defaultValue="transferencia">
              {Object.entries(PAGOS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Cliente (opcional)">
            <input name="cliente" className={finInput} placeholder="Nombre o @usuario" />
          </Campo>
          <LineasEditor libros={libros} precioLabel="Precio c/u" />
          <Campo label="Envío que te pagó ($)">
            <input name="envio" className={finInput} inputMode="numeric" placeholder="0" />
          </Campo>
          <Campo label="Notas (opcional)" className="sm:col-span-1 lg:col-span-2">
            <input name="notas" className={finInput} />
          </Campo>
          <label className="flex items-center gap-2 self-end pb-3 text-[13px] font-bold">
            <input type="checkbox" name="descontar" defaultChecked className="h-5 w-5 accent-forest" />
            Restar del stock
          </label>
        </FinForm>
        <p className="mt-3 text-[12px] font-medium">
          El precio sugerido es el de transferencia; cambialo si cobraste otro. El envío que pagaste vos va en Gastos.
        </p>
      </details>

      {Object.entries(SAGAS_VENTA).map(([key, saga]) => (
        <details key={key} className="mt-4 rounded-card border-2 border-forest bg-cream p-5">
          <summary className="cursor-pointer text-[15px] font-bold">+ Cargar una saga de {saga.nombre} (despacha el proveedor)</summary>
          <FinForm action={crearSaga} submit="Guardar saga" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="saga" value={key} />
            <Campo label="Fecha">
              <input name="fecha" type="date" defaultValue={hoy()} className={finInput} required />
            </Campo>
            <Campo label="Por dónde la vendiste">
              <select name="canal" className={finInput} defaultValue="instagram">
                {canalesDeVenta.map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Cobraste ($)">
              <input name="cobrado" className={finInput} inputMode="numeric" defaultValue={saga.cobrado} required />
            </Campo>
            <Campo label="Te costó ($)">
              <input name="costo" className={finInput} inputMode="numeric" defaultValue={saga.costo} required />
            </Campo>
            <Campo label="Cómo pagó">
              <select name="pago" className={finInput} defaultValue="transferencia">
                {Object.entries(PAGOS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Cliente (opcional)">
              <input name="cliente" className={finInput} placeholder="Nombre o @usuario" />
            </Campo>
            <Campo label="Notas (opcional)" className="sm:col-span-2">
              <input name="notas" className={finInput} />
            </Campo>
          </FinForm>
          <p className="mt-3 text-[12px] font-medium">No toca tu stock. Cuenta como venta de la tienda, en el canal que elijas.</p>
        </details>
      ))}

      <details className="mt-4 rounded-card border-2 border-forest bg-cream p-5">
        <summary className="cursor-pointer text-[15px] font-bold">+ Cargar una venta mayorista (despacha el proveedor)</summary>
        <FinForm action={crearVentaMayorista} submit="Guardar venta mayorista" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo label="Fecha">
            <input name="fecha" type="date" defaultValue={hoy()} className={finInput} required />
          </Campo>
          <Campo label="Cantidad de libros">
            <input name="cantidad" className={finInput} inputMode="numeric" placeholder="12" required />
          </Campo>
          <Campo label="Facturación ($)">
            <input name="facturacion" className={finInput} inputMode="numeric" placeholder="88.820" required />
          </Campo>
          <Campo label="Tu ganancia ($)">
            <input name="ganancia" className={finInput} inputMode="numeric" placeholder="13.500" required />
          </Campo>
          <Campo label="Cómo pagó">
            <select name="pago" className={finInput} defaultValue="transferencia">
              {Object.entries(PAGOS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Cliente (opcional)">
            <input name="cliente" className={finInput} />
          </Campo>
          <Campo label="Notas (opcional)" className="sm:col-span-2">
            <input name="notas" className={finInput} />
          </Campo>
        </FinForm>
        <p className="mt-3 text-[12px] font-medium">
          No toca tu stock: el costo se calcula como facturación menos ganancia y la venta aparece en el canal Mayorista.
        </p>
      </details>

      <nav aria-label="Mes" className="mt-10 flex flex-wrap gap-2">
        {meses.map((m) => (
          <Link
            key={m}
            href={`/admin/ventas?p=${m}`}
            aria-current={m === p.key ? 'page' : undefined}
            className={`btn h-9 px-3.5 text-[13px] capitalize ${m === p.key ? 'bg-forest text-cream' : 'border-[1.5px] border-ink'}`}
          >
            {nombreMes(m, true)}
          </Link>
        ))}
        <a href={`/admin/ventas/csv?p=${p.key}`} className="btn h-9 bg-mustard px-3.5 text-[13px] text-forest">
          Descargar Excel (CSV)
        </a>
      </nav>

      <p className="mt-4 text-[14px] font-bold">
        {p.label[0].toUpperCase() + p.label.slice(1)}: {r.pedidos} ventas · {r.libros} libros · {$(r.facturacion)} · margen bruto {$(r.margenBruto)}
      </p>

      {ventas.length === 0 ? (
        <div className="mt-4">
          <Vacio>No hay ventas en este mes.</Vacio>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className={`${tabla} min-w-[960px]`}>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Venta</th>
                <th>Canal</th>
                <th>Libros</th>
                <th>Pago</th>
                <th className="text-right">Cobrado</th>
                <th className="text-right">Costo</th>
                <th className="text-right">Margen</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ventas.map((v) => (
                <tr key={v.id} id={v.id} className="align-top">
                  <td className="whitespace-nowrap">{fechaCorta(v.fecha)}</td>
                  <td>
                    {v.fuente === 'web' ? (
                      <Link href={v.href} className="font-bold underline underline-offset-2">
                        {v.id}
                      </Link>
                    ) : (
                      <span className="font-bold">A mano</span>
                    )}
                    <span className="block text-[12px]">{v.cliente}</span>
                    {v.fuente === 'manual' &&
                      v.canal !== 'mayorista' &&
                      !v.saga &&
                      (v.opinada ? (
                        <span className="mt-2 block text-[12px] font-bold text-forest">✓ Ya opinó</span>
                      ) : (
                        <LinkOpinion ventaId={v.id} />
                      ))}
                    {v.fuente === 'manual' && (v.regalo?.monto ?? regaloDeVenta(v)) > 0 && (
                      <SumarRegalos ventaId={v.id} monto={v.regalo?.monto ?? regaloDeVenta(v)} email={v.regalo?.email} />
                    )}
                  </td>
                  <td>
                    {v.fuente === 'web' ? (
                      <form action={cambiarCanalPedido} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={v.id} />
                        <select
                          name="canal"
                          defaultValue={v.canal}
                          aria-label={`Canal del pedido ${v.id}`}
                          className="h-8 rounded-[8px] border-[1.5px] border-ink bg-cream px-1.5 text-[12px] font-medium"
                        >
                          <option value="auto">Automático</option>
                          {Object.entries(CANALES).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="text-[11px] font-bold underline">
                          Cambiar
                        </button>
                      </form>
                    ) : v.saga ? (
                      <form action={marcarSaga} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={v.id} />
                        <select
                          name="canal"
                          defaultValue={v.canal}
                          aria-label={`Canal de la saga ${v.id}`}
                          className="h-8 rounded-[8px] border-[1.5px] border-ink bg-cream px-1.5 text-[12px] font-medium"
                        >
                          {canalesDeVenta.map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="text-[11px] font-bold underline">
                          Cambiar
                        </button>
                      </form>
                    ) : (
                      <>
                        {CANALES[v.canal]}
                        {v.canal === 'mayorista' && v.libros === SAGAS_VENTA.juegos.libros && (
                          <form action={marcarSaga} className="mt-1">
                            <input type="hidden" name="id" value={v.id} />
                            <input type="hidden" name="canal" value="instagram" />
                            <button type="submit" className="text-left text-[11px] font-bold underline">
                              Es una saga
                            </button>
                          </form>
                        )}
                      </>
                    )}
                    {v.porAnuncio && <span className="mt-1 block text-[11px] font-bold text-rust">vino por anuncio</span>}
                  </td>
                  <td className="max-w-[280px]">
                    {v.lineas.map((l, i) => (
                      <span key={`${l.id}-${i}`} className="block">
                        {l.qty} × {l.title}
                      </span>
                    ))}
                    {v.fuente === 'manual' && v.canal !== 'mayorista' && !v.saga && (
                      <details className="mt-2 text-[12px]">
                        <summary className="cursor-pointer font-bold underline">Corregir precios</summary>
                        <form action={corregirPreciosVenta} className="mt-2 flex flex-col gap-1.5">
                          <input type="hidden" name="id" value={v.id} />
                          {v.lineas.map((l, i) => (
                            <label key={l.id} className="flex items-center justify-between gap-2">
                              <span className="truncate">{l.title}</span>
                              <input
                                name={`precio_${i}`}
                                defaultValue={Math.round(l.ingreso / l.qty)}
                                inputMode="numeric"
                                aria-label={`Precio c/u de ${l.title}`}
                                className="h-7 w-[84px] rounded-[6px] border border-ink bg-cream px-1.5 text-right"
                              />
                            </label>
                          ))}
                          <button type="submit" className="self-start font-bold text-forest underline">
                            Guardar precios
                          </button>
                        </form>
                      </details>
                    )}
                  </td>
                  <td>{v.pago === 'mercadopago' ? 'Mercado Pago' : PAGOS[v.pago]}</td>
                  <td className="text-right">
                    {$(v.total)}
                    {v.envioCobrado > 0 && <span className="block text-[11px]">envío {$(v.envioCobrado)}</span>}
                  </td>
                  <td className="text-right">
                    {$(v.costoLibros)}
                    {v.costoEstimado && <span className="block text-[11px]">estimado</span>}
                  </td>
                  <td className="text-right font-bold">{$(v.ingresoLibros - v.costoLibros)}</td>
                  <td className="text-right">
                    {v.fuente === 'manual' && (
                      <form action={borrarVenta}>
                        <input type="hidden" name="id" value={v.id} />
                        <ConfirmButton
                          message="¿Borrar esta venta? Si había restado stock, las unidades vuelven."
                          className="text-[12px] font-bold text-brick underline"
                        >
                          Borrar
                        </ConfirmButton>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </FinShell>
  );
}
