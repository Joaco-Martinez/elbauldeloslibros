import type { Metadata } from 'next';
import { borrarCompra, crearCompra, guardarCosto, marcarRecibida } from '@/app/admin/numeros/actions';
import { ConfirmButton } from '@/components/admin/ConfirmButton';
import { FinForm } from '@/components/admin/finanzas/FinForm';
import { LineasEditor } from '@/components/admin/finanzas/LineasEditor';
import { FinShell } from '@/components/admin/finanzas/Shell';
import { $, Bloque, Campo, fechaCorta, finInput, pct, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { books, categories, fullTitle } from '@/data/books';
import { getCostos } from '@/lib/finanzas/costos';
import { comprasStore, hoy } from '@/lib/finanzas/datos';
import { getStockMap } from '@/lib/stock';

export const metadata: Metadata = { title: 'Compras', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function ComprasPage() {
  const [costos, stock, comprasMap] = await Promise.all([getCostos(), getStockMap(), comprasStore.all()]);
  const compras = Object.values(comprasMap).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.createdAt.localeCompare(a.createdAt));
  const libros = [...books]
    .sort((a, b) => a.title.localeCompare(b.title, 'es'))
    .map((b) => ({ id: b.id, title: fullTitle(b), sugerido: costos[b.id]?.costo ?? 0 }));
  const pendientes = compras.filter((c) => c.estado === 'pedido');

  return (
    <FinShell title="Compras." current="compras">
      <p className="max-w-[75ch] text-[13px] font-medium leading-[1.5]">
        Los pedidos de libros a tus proveedores. Al marcar una compra como <strong>recibida</strong>, las unidades se suman solas al
        stock y el costo de cada libro se actualiza con el de esa compra. El flete de la compra cuenta como gasto de envíos.
      </p>

      <div className="mt-6 rounded-card border-2 border-forest p-5">
        <h2 className="text-[15px] font-bold">+ Cargar una compra</h2>
        <FinForm action={crearCompra} submit="Guardar compra" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo label="Fecha">
            <input name="fecha" type="date" defaultValue={hoy()} className={finInput} required />
          </Campo>
          <Campo label="Proveedor" className="lg:col-span-2">
            <input name="proveedor" className={finInput} placeholder="Ej.: Distribuidora X" />
          </Campo>
          <Campo label="Flete ($)">
            <input name="flete" className={finInput} inputMode="numeric" placeholder="0" />
          </Campo>
          <LineasEditor libros={libros} precioLabel="Costo c/u" />
          <Campo label="Notas (opcional)" className="lg:col-span-3">
            <input name="notas" className={finInput} />
          </Campo>
          <label className="flex items-center gap-2 self-end pb-3 text-[13px] font-bold">
            <input type="checkbox" name="recibido" className="h-5 w-5 accent-forest" />
            Ya llegó (sumar al stock)
          </label>
        </FinForm>
        <p className="mt-3 text-[12px] font-medium">
          ¿Un libro nuevo que todavía no está en la web? Primero agregalo en Libros (con 0 de stock) y después cargá la compra.
        </p>
      </div>

      <Bloque title="Pedidos a proveedores" hint={pendientes.length ? `${pendientes.length} sin recibir.` : undefined}>
        {compras.length === 0 ? (
          <Vacio>Todavía no cargaste compras.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tabla} min-w-[820px]`}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th>Libros</th>
                  <th className="text-right">Libros $</th>
                  <th className="text-right">Flete</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {compras.map((c) => {
                  const totalLibros = c.lineas.reduce((s, l) => s + l.qty * l.unitCost, 0);
                  return (
                    <tr key={c.id} className="align-top">
                      <td className="whitespace-nowrap">{fechaCorta(c.fecha)}</td>
                      <td className="font-bold">
                        {c.proveedor}
                        {c.notas && <span className="block text-[12px] font-medium">{c.notas}</span>}
                      </td>
                      <td>
                        {c.lineas.map((l) => (
                          <span key={l.id} className="block">
                            {l.qty} × {l.title} <span className="text-[12px]">({$(l.unitCost)} c/u)</span>
                          </span>
                        ))}
                      </td>
                      <td className="text-right">{$(totalLibros)}</td>
                      <td className="text-right">{c.flete ? $(c.flete) : '—'}</td>
                      <td>
                        {c.estado === 'recibido' ? (
                          <span className="rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-bold text-cream">
                            Recibida {c.recibidoEl ? fechaCorta(c.recibidoEl) : ''}
                          </span>
                        ) : (
                          <form action={marcarRecibida}>
                            <input type="hidden" name="id" value={c.id} />
                            <ConfirmButton
                              message="¿Llegaron los libros? Se suman al stock y se actualiza el costo de cada uno."
                              className="btn h-8 bg-mustard px-3 text-[12px] text-forest"
                            >
                              Marcar recibida
                            </ConfirmButton>
                          </form>
                        )}
                      </td>
                      <td className="text-right">
                        <form action={borrarCompra}>
                          <input type="hidden" name="id" value={c.id} />
                          <ConfirmButton
                            message={
                              c.estado === 'recibido'
                                ? '¿Borrar esta compra? Las unidades que había sumado se restan del stock.'
                                : '¿Borrar este pedido al proveedor?'
                            }
                            className="text-[12px] font-bold text-brick underline"
                          >
                            Borrar
                          </ConfirmButton>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Bloque>

      <Bloque
        title="Costo por libro"
        id="costos"
        hint="Lo que te sale cada libro. Con esto se calcula el margen. Los que dicen “estimado” salen de tu precio con transferencia ÷ 1,7 (costo + 70%): cargá el real cuando lo tengas. Dejalo vacío para volver al estimado."
      >
        {categories.map((cat) => {
          const list = books.filter((b) => b.category === cat.id);
          if (!list.length) return null;
          return (
            <div key={cat.id} className="mt-6">
              <h3 className="text-[14px] font-bold uppercase tracking-wide text-rust">{cat.label}</h3>
              <ul className="mt-2 divide-y-2 divide-beige rounded-card border-2 border-beige">
                {list.map((b) => {
                  const c = costos[b.id];
                  const margen = c ? (b.precioTransferencia - c.costo) / b.precioTransferencia : 0;
                  return (
                    <li key={b.id} className="grid items-center gap-3 px-4 py-3 md:grid-cols-[1fr_auto]">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold">{fullTitle(b)}</p>
                        <p className="text-[12px] font-medium">
                          Precio transferencia {$(b.precioTransferencia)} · costo {c ? $(c.costo) : '—'}
                          {c?.estimado && <span className="ml-1 rounded-full bg-beige px-2 py-[1px] text-[11px] font-bold">estimado</span>} ·
                          margen {pct(margen)} · stock {stock[b.id] ?? 'sin controlar'}
                        </p>
                      </div>
                      <FinForm action={guardarCosto} submit="Guardar" resetOnOk={false} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={b.id} />
                        <label className="sr-only" htmlFor={`costo-${b.id}`}>
                          Costo de {b.title}
                        </label>
                        <input
                          id={`costo-${b.id}`}
                          name="costo"
                          inputMode="numeric"
                          defaultValue={c && !c.estimado ? c.costo : ''}
                          placeholder={c ? String(c.costo) : 'Costo'}
                          className="h-11 w-28 rounded-[12px] border-[1.5px] border-ink bg-cream px-3 text-[14px] font-medium"
                        />
                      </FinForm>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </Bloque>
    </FinShell>
  );
}
