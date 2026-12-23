import Link from 'next/link';
import { $, pct, tabla, Tarjeta } from '@/components/admin/finanzas/ui';
import { CATEGORIAS_GASTO, hoy, type CategoriaGasto } from '@/lib/finanzas/datos';
import { carritos, mesEnCurso, reponer } from '@/lib/finanzas/extras';
import { diasEntre, nombreMes, rotacion, serie, sumarDias, type Punto } from '@/lib/finanzas/metricas';
import { needsPersonList } from '@/lib/instagram/store';
import { orderStore } from '@/lib/orderStore';
import type { VistaProps } from './vistas';

/** Lo que hay que mirar todos los días: cuánto quedó, la meta, seis tarjetas y qué hacer hoy. */
export async function Resumen({ datos, p, r, prev }: VistaProps) {
  const puntos = serie(datos, p);
  const mes = mesEnCurso(datos);
  const [rot, carts, chats, orders] = await Promise.all([
    rotacion(datos),
    carritos({ desde: sumarDias(hoy(), -30), hasta: hoy() }),
    needsPersonList().then((l) => l.length).catch(() => 0),
    orderStore.list(10_000),
  ]);
  const aReponer = await reponer(datos, rot.libros);
  const quieto = rot.libros.filter((l) => l.diasSinVender === null || l.diasSinVender >= 45).reduce((s, l) => s + l.capital, 0);
  const preparar = orders.filter((o) => o.status === 'pago_confirmado' || o.status === 'preparando').length;
  const sinEscribir = carts.abandonados - carts.contactados;
  const avance = mes.meta > 0 ? Math.min(1, Math.max(0, mes.gananciaNeta / mes.meta)) : 0;
  const esperado = mes.dia / mes.diasDelMes;
  const x = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });
  const barras = (f: (d: (typeof puntos)[number]) => number, texto: (n: number) => string = $) =>
    desdeLaPrimera(puntos).map((d) => ({ label: d.label, value: f(d), detalle: `${d.label}: ${texto(f(d))}` }));
  const alDia = p.hasta === hoy() && p.paso === 'dia';
  const ultimo = puntos[puntos.length - 1]?.gananciaNeta ?? 0;
  const dias = diasEntre(p.desde, p.hasta) + 1;
  const deCada100 = r.facturacion ? pct(r.publicidad / r.facturacion) : '';

  const otros = r.gastos.fletes + r.gastos.packaging + r.gastos.comisiones + r.gastos.otros;
  const reparto = [
    { label: 'Costo de los libros', value: r.costoLibros, color: 'bg-leather' },
    { label: 'Publicidad', value: r.publicidad, color: 'bg-mustard' },
    { label: 'Servicios (web, apps)', value: r.gastos.servicios, color: 'bg-brick' },
    { label: 'Envíos, packaging y otros', value: otros, color: 'bg-orange' },
    { label: 'Te queda', value: r.gananciaNeta, color: 'bg-forest' },
  ].filter((f) => f.value !== 0);
  const maxTipo = Math.max(...r.porTipo.map((t) => t.margen), 1);

  const tareas: [string, string][] = [];
  if (chats) tareas.push([`${chats} chat${chats > 1 ? 's' : ''} de Instagram espera${chats > 1 ? 'n' : ''} a una persona`, '/admin/instagram']);
  if (preparar) tareas.push([`${preparar} pedido${preparar > 1 ? 's' : ''} de la web para preparar o enviar`, '/admin/pedidos']);
  if (sinEscribir > 0) tareas.push([`${sinEscribir} carrito${sinEscribir > 1 ? 's' : ''} abandonado${sinEscribir > 1 ? 's' : ''} sin contactar`, '/admin/carritos']);
  if (aReponer.length) tareas.push([`${aReponer.length} libro${aReponer.length > 1 ? 's' : ''} que vendiste, agotado${aReponer.length > 1 ? 's' : ''} o por agotarse`, '/admin/numeros?v=stock']);
  if (quieto) tareas.push([`${$(quieto)} en libros que no se venden hace 45 días o más`, '/admin/numeros?v=stock']);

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
    <>
      <div className="mt-6 grid gap-6 rounded-card bg-forest p-5 text-cream md:grid-cols-2 md:p-7">
        <div>
          <p className="text-[14px] font-bold">{r.gananciaNeta < 0 ? 'Perdiste' : 'Te quedó'} (ganancia neta)</p>
          <p className="display mt-1 text-[2.8rem] leading-none md:text-[3.6rem]">{$(r.gananciaNeta)}</p>
          <p className="mt-3 text-[13px] font-medium">Después de pagar los libros, la publicidad y todos los gastos.</p>
          <Comparacion actual={r.gananciaNeta} anterior={prev.gananciaNeta} />
        </div>
        {mes.meta > 0 ? (
          <div className="self-center">
            <p className="flex items-baseline justify-between gap-3 text-[14px] font-bold">
              <span>
                Meta de {nombreMes(mes.ym).split(' ')[0]}: {$(mes.meta)}
              </span>
              <span className="display text-[1.6rem] leading-none">{pct(avance)}</span>
            </p>
            <div
              className="relative mt-3 h-4"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(avance * 100)}
              aria-label="Avance de la meta"
            >
              <div className="absolute inset-0 rounded-full bg-cream opacity-20" />
              <div className="relative h-full rounded-full bg-mustard" style={{ width: `${avance * 100}%` }} />
              <div className="absolute -top-1 h-6 w-[2px] bg-cream" style={{ left: `${esperado * 100}%` }} />
            </div>
            <p className="mt-3 text-[13px] font-medium leading-[1.5]">
              La raya marca hoy: día {mes.dia} de {mes.diasDelMes}. A este ritmo cerrás el mes en {$(mes.proyeccionNeta)}.{' '}
              <Link href="/admin/numeros?v=meta" className="font-bold underline underline-offset-2">
                Ver detalle
              </Link>
            </p>
          </div>
        ) : (
          <p className="self-center text-[13px] font-medium">
            <Link href="/admin/numeros?v=meta#ajustes" className="font-bold underline underline-offset-2">
              Poné una meta de ganancia
            </Link>{' '}
            y acá ves cuánto te falta.
          </p>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tarjeta label="Facturación" value={$(r.facturacion)} hint="Lo que pagaron los clientes" barras={barras((d) => d.facturacion)} actual={r.facturacion} anterior={prev.facturacion} />
        <Tarjeta
          label="Margen de los libros"
          value={$(r.margenBruto)}
          hint={`${pct(r.ingresoLibros ? r.margenBruto / r.ingresoLibros : 0)} de lo que entra`}
          barras={barras((d) => d.margenBruto)}
          actual={r.margenBruto}
          anterior={prev.margenBruto}
        />
        <Tarjeta
          label="Ventas"
          value={String(r.pedidos)}
          hint={`${r.libros} libros · ${$(r.ticketMedio)} por venta`}
          barras={barras((d) => d.pedidos, (n) => `${n} venta(s)`)}
          actual={r.pedidos}
          anterior={prev.pedidos}
        />
        <Tarjeta
          label="Publicidad"
          value={$(r.publicidad)}
          hint={deCada100 ? `${deCada100} de lo que entra` : 'Se carga en Gastos'}
          barras={barras((d) => d.publicidad)}
          actual={r.publicidad}
          anterior={prev.publicidad}
          menosEsMejor
        />
        <Tarjeta
          label="Volvió por cada $ 1 de anuncios"
          value={r.roasTienda === null ? '—' : `$ ${x(r.roasTienda)}`}
          hint={r.roasTienda === null ? 'Sin publicidad cargada' : r.roasMinimo === null ? 'Sin ventas de la tienda' : `Necesitás $ ${x(r.roasMinimo)} para no perder. Sin mayoristas.`}
        >
          {r.roasTienda !== null && r.roasMinimo !== null && <Medidor valor={r.roasTienda} minimo={r.roasMinimo} />}
        </Tarjeta>
        <Tarjeta
          label={alDia ? 'Ganancia de hoy' : 'Ganancia por día'}
          value={$(alDia ? ultimo : r.gananciaNeta / dias)}
          hint={alDia ? `Promedio del período: ${$(r.gananciaNeta / dias)} por día` : 'Promedio del período'}
          barras={barras((d) => d.gananciaNeta)}
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <section aria-label="De cada $ 100 que entraron" className="rounded-card border-2 border-beige p-5">
          <h2 className="text-[16px] font-bold">De cada $ 100 que entraron</h2>
          {r.facturacion === 0 ? (
            <p className="mt-3 text-[13px] font-medium">No hay ventas en este período.</p>
          ) : (
            <>
              <div className="mt-4 flex h-6 gap-[2px]" aria-hidden="true">
                {reparto
                  .filter((f) => f.value > 0)
                  .map((f) => (
                    <div key={f.label} className={`min-w-[3px] rounded-[4px] ${f.color}`} style={{ flexGrow: f.value, flexBasis: 0 }} />
                  ))}
              </div>
              <ul className="mt-4 space-y-2 text-[14px]">
                {reparto.map((f) => (
                  <li key={f.label} className="flex items-center gap-2.5">
                    <span className={`h-3 w-3 shrink-0 rounded-[3px] ${f.value < 0 ? 'bg-brick' : f.color}`} />
                    <span className={`flex-1 ${f.label === 'Te queda' ? 'font-bold' : 'font-medium'}`}>{f.label === 'Te queda' && f.value < 0 ? 'Perdés' : f.label}</span>
                    <strong className="tabular-nums">$ {x(Math.abs((f.value / r.facturacion) * 100))}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-label="Qué te deja más" className="rounded-card border-2 border-beige p-5">
          <h2 className="text-[16px] font-bold">Qué te deja más</h2>
          <p className="mt-1 text-[12px] font-medium">Margen de los libros, antes de la publicidad y los gastos.</p>
          {r.porTipo.length === 0 ? (
            <p className="mt-3 text-[13px] font-medium">No hay ventas en este período.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {r.porTipo.map((t) => (
                <li key={t.key}>
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="font-bold">
                      {t.label} <span className="text-[12px] font-medium">· {t.pedidos === 1 ? '1 venta' : `${t.pedidos} ventas`}</span>
                    </span>
                    <strong className="tabular-nums">{$(t.margen)}</strong>
                  </div>
                  <div className="mt-1.5 h-2.5 rounded-full bg-beige">
                    <div className="h-2.5 rounded-full bg-forest" style={{ width: `${Math.max(1, (t.margen / maxTipo) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {tareas.length > 0 && (
        <section aria-label="Para hacer hoy" className="mt-3 rounded-card border-2 border-mustard p-5">
          <h2 className="text-[16px] font-bold">Para hacer hoy</h2>
          <ul className="mt-2 divide-y divide-beige text-[14px] font-medium">
            {tareas.map(([texto, href]) => (
              <li key={texto}>
                <Link href={href} className="focus-ring flex items-center justify-between gap-3 py-2.5 hover:underline">
                  {texto}
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="mt-3 rounded-card border-2 border-beige p-5">
        <summary className="cursor-pointer text-[16px] font-bold">Ver la cuenta completa, línea por línea</summary>
        <p className="mt-2 text-[13px] font-medium">Las compras de libros no son gasto: su costo se cuenta recién cuando vendés cada libro.</p>
        <div className="mt-3 overflow-x-auto">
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
      </details>
    </>
  );
}

/** Saca los días vacíos del principio (deja al menos 7), así las barras no quedan apretadas a la derecha. */
function desdeLaPrimera(puntos: Punto[]) {
  const i = puntos.findIndex((d) => d.pedidos || d.publicidad || d.gananciaNeta);
  return i < 0 ? puntos : puntos.slice(Math.max(0, Math.min(i, puntos.length - 7)));
}

function Comparacion({ actual, anterior }: { actual: number; anterior: number }) {
  if (!anterior) return null;
  return (
    <p className="mt-1 text-[13px] font-bold">
      {actual >= anterior ? '▲' : '▼'} Período anterior: {$(anterior)}
    </p>
  );
}

/** Barra con una marca en el mínimo para no perder. */
function Medidor({ valor, minimo }: { valor: number; minimo: number }) {
  const tope = Math.max(valor, minimo) * 1.25;
  return (
    <div className="relative my-[18px] h-3 rounded-full bg-beige" aria-hidden="true">
      <div className={`h-full rounded-full ${valor >= minimo ? 'bg-forest' : 'bg-brick'}`} style={{ width: `${(valor / tope) * 100}%` }} />
      <div className="absolute -top-1.5 h-6 w-[3px] bg-mustard" style={{ left: `${(minimo / tope) * 100}%` }} />
    </div>
  );
}
