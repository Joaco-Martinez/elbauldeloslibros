import Link from 'next/link';
import { $, Bloque, corto, fechaCorta, GraficoLinea, Kpi, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { reponer } from '@/lib/finanzas/extras';
import { evolucionStock, rotacion } from '@/lib/finanzas/metricas';
import type { VistaProps } from './vistas';

export async function Stock({ datos }: VistaProps) {
  const [rot, stockHist] = await Promise.all([rotacion(datos), evolucionStock(datos, 90)]);
  const aReponer = await reponer(datos, rot.libros);
  const pendientes = datos.compras.filter((c) => c.estado === 'pedido');
  const quietos = rot.libros.filter((l) => l.diasSinVender === null || l.diasSinVender >= 45);
  return (
    <>
      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Plata en stock" value={$(rot.capital)} hint={`${rot.unidades} libros en el depósito, a lo que te costaron.`} />
        <Kpi
          label="Plata quieta"
          value={$(quietos.reduce((s, l) => s + l.capital, 0))}
          hint={`${quietos.length} título(s) sin venderse hace 45 días o más.`}
        />
        <Kpi label="Para reponer" value={String(aReponer.length)} hint="Títulos que se vendieron y están agotados o por agotarse." />
      </div>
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
    </>
  );
}
