import type { Metadata } from 'next';
import Link from 'next/link';
import { borrarGasto, crearGasto } from '@/app/admin/numeros/actions';
import { ConfirmButton } from '@/components/admin/ConfirmButton';
import { FinForm } from '@/components/admin/finanzas/FinForm';
import { GastoCampos } from '@/components/admin/finanzas/GastoCampos';
import { FinShell } from '@/components/admin/finanzas/Shell';
import { $, fechaCorta, Ranking, tabla, Vacio } from '@/components/admin/finanzas/ui';
import { CATEGORIAS_GASTO, hoy, PLATAFORMAS, type CategoriaGasto } from '@/lib/finanzas/datos';
import { cargarDatos, mesAnterior, nombreMes, periodo } from '@/lib/finanzas/metricas';

export const metadata: Metadata = { title: 'Gastos', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ p?: string }> };

export default async function GastosPage({ searchParams }: Props) {
  const { p: pParam } = await searchParams;
  const p = periodo(pParam ?? hoy().slice(0, 7));
  const datos = await cargarDatos();
  const gastos = datos.gastos.filter((g) => g.fecha >= p.desde && g.fecha <= p.hasta);
  const fletesCompras = datos.compras.filter((c) => c.fecha >= p.desde && c.fecha <= p.hasta && c.flete > 0);
  const porCategoria = (Object.keys(CATEGORIAS_GASTO) as CategoriaGasto[])
    .map((k) => ({
      key: k,
      label: CATEGORIAS_GASTO[k],
      total: gastos.filter((g) => g.categoria === k).reduce((s, g) => s + g.monto, 0) + (k === 'fletes' ? fletesCompras.reduce((s, c) => s + c.flete, 0) : 0),
    }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const total = porCategoria.reduce((s, c) => s + c.total, 0);
  const meses = [hoy().slice(0, 7)];
  for (let i = 0; i < 11; i++) meses.push(mesAnterior(meses[meses.length - 1]));

  return (
    <FinShell title="Gastos." current="gastos">
      <p className="max-w-[75ch] text-[13px] font-medium leading-[1.5]">
        Cargá acá lo que gastás para vender: anuncios, envíos que pagás vos (Correo, Uber, cadetes), packaging, comisiones del banco,
        apps. La compra de libros no va acá: va en{' '}
        <Link href="/admin/compras" className="font-bold underline underline-offset-2">
          Compras
        </Link>
        . La comisión de Mercado Pago se calcula sola con el % de los{' '}
        <Link href="/admin/numeros?v=meta#ajustes" className="font-bold underline underline-offset-2">
          Ajustes
        </Link>
        .
      </p>

      <div className="mt-6 rounded-card border-2 border-forest p-5">
        <h2 className="text-[15px] font-bold">+ Cargar un gasto</h2>
        <FinForm action={crearGasto} submit="Guardar gasto" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <GastoCampos hoy={hoy()} categorias={CATEGORIAS_GASTO} plataformas={PLATAFORMAS} />
        </FinForm>
      </div>

      <nav aria-label="Mes" className="mt-10 flex flex-wrap gap-2">
        {meses.map((m) => (
          <Link
            key={m}
            href={`/admin/gastos?p=${m}`}
            aria-current={m === p.key ? 'page' : undefined}
            className={`btn h-9 px-3.5 text-[13px] capitalize ${m === p.key ? 'bg-forest text-cream' : 'border-[1.5px] border-ink'}`}
          >
            {nombreMes(m, true)}
          </Link>
        ))}
      </nav>

      <p className="mt-4 text-[14px] font-bold">
        {p.label[0].toUpperCase() + p.label.slice(1)}: {$(total)} en gastos cargados
      </p>

      {gastos.length === 0 && fletesCompras.length === 0 ? (
        <div className="mt-4">
          <Vacio>No cargaste gastos en este mes.</Vacio>
        </div>
      ) : (
        <div className="mt-4 grid gap-10 lg:grid-cols-[1fr_1.6fr]">
          <Ranking filas={porCategoria} valor={(c) => c.total} />
          <div className="overflow-x-auto">
            <table className={`${tabla} !min-w-[520px]`}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Categoría</th>
                  <th>Detalle</th>
                  <th className="text-right">Monto</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {gastos.map((g) => (
                  <tr key={g.id}>
                    <td className="whitespace-nowrap">{fechaCorta(g.fecha)}</td>
                    <td>
                      {CATEGORIAS_GASTO[g.categoria]}
                      {g.plataforma && <span className="block text-[11px]">{PLATAFORMAS[g.plataforma]}</span>}
                    </td>
                    <td>{g.detalle}</td>
                    <td className="text-right font-bold">{$(g.monto)}</td>
                    <td className="text-right">
                      <form action={borrarGasto}>
                        <input type="hidden" name="id" value={g.id} />
                        <ConfirmButton message="¿Borrar este gasto?" className="text-[12px] font-bold text-brick underline">
                          Borrar
                        </ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
                {fletesCompras.map((c) => (
                  <tr key={c.id}>
                    <td className="whitespace-nowrap">{fechaCorta(c.fecha)}</td>
                    <td>Envíos y fletes</td>
                    <td>Flete de la compra a {c.proveedor}</td>
                    <td className="text-right font-bold">{$(c.flete)}</td>
                    <td className="text-right text-[11px]">desde Compras</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </FinShell>
  );
}
