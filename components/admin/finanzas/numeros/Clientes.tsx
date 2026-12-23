import Link from 'next/link';
import { $, Bloque, fechaCorta, Kpi, pct, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { carritos, clientes } from '@/lib/finanzas/extras';
import type { VistaProps } from './vistas';

export async function Clientes({ datos, p }: VistaProps) {
  const cli = clientes(datos, p);
  const carts = await carritos(p);
  return (
    <>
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
    </>
  );
}
