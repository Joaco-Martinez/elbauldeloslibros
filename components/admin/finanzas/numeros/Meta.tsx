import { $, Bloque, Campo, finInput, Kpi, pct } from '@/components/admin/finanzas/ui';
import { FinForm } from '@/components/admin/finanzas/FinForm';
import { guardarAjustes } from '@/app/admin/numeros/actions';
import { caja, mesEnCurso } from '@/lib/finanzas/extras';
import { nombreMes } from '@/lib/finanzas/metricas';
import type { VistaProps } from './vistas';

/** Meta del mes, punto de equilibrio, caja y ajustes. */
export async function Meta({ datos }: VistaProps) {
  const mes = mesEnCurso(datos);
  const cj = await caja(datos);
  const avance = mes.meta > 0 ? Math.min(1, Math.max(0, mes.gananciaNeta / mes.meta)) : 0;
  const esperado = mes.dia / mes.diasDelMes;
  return (
    <>
      <Bloque
        title={`${nombreMes(mes.ym)}: cómo venimos`}
        id="mes"
        hint="Siempre muestra el mes actual, no depende del período. La proyección supone que seguís vendiendo al mismo ritmo que hasta hoy."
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
                    {mes.libros >= mes.librosEquilibrio ? ' ✓ cubiertos' : `, faltan ${mes.librosEquilibrio - mes.libros}`} (sin mayoristas ni sagas)
                  </span>
                </p>
                <p className="mt-2 text-[13px] font-medium">
                  Gastos fijos {$(mes.gastosFijos)}
                  {mes.fijosDe === 'servicios' ? ' (lo cargado este mes en Servicios)' : ''} ÷ {$(mes.margenPorLibro)} que te queda en
                  promedio por libro (últimos 90 días, sin mayoristas ni sagas). La publicidad y los envíos van aparte.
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
    </>
  );
}
