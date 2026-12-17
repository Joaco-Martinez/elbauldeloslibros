import { isAdmin } from '@/lib/adminAuth';
import { CANALES } from '@/lib/canales';
import { hoy, PAGOS } from '@/lib/finanzas/datos';
import { cargarDatos, periodo } from '@/lib/finanzas/metricas';

export const dynamic = 'force-dynamic';

const cell = (v: string | number) => {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Libro de ventas del mes en CSV (separado por ";" para que Excel en español lo abra en columnas). */
export async function GET(request: Request) {
  if (!(await isAdmin())) return new Response('No autorizado', { status: 401 });
  const p = periodo(new URL(request.url).searchParams.get('p') ?? hoy().slice(0, 7));
  const datos = await cargarDatos();
  const rows: (string | number)[][] = [
    ['Fecha', 'Venta', 'Origen', 'Canal', 'Cliente', 'Provincia', 'Libros', 'Unidades', 'Pago', 'Venta libros', 'Envío cobrado', 'Total cobrado', 'Costo libros', 'Margen bruto', 'Comisión'],
  ];
  for (const v of [...datos.ventas].reverse()) {
    if (v.fecha < p.desde || v.fecha > p.hasta) continue;
    rows.push([
      v.fecha,
      v.id,
      v.fuente === 'web' ? 'Web' : 'A mano',
      CANALES[v.canal],
      v.cliente,
      v.provincia ?? '',
      v.lineas.map((l) => `${l.qty} x ${l.title}`).join(' | '),
      v.libros,
      PAGOS[v.pago],
      v.ingresoLibros,
      v.envioCobrado,
      v.total,
      v.costoLibros,
      v.ingresoLibros - v.costoLibros,
      v.comision,
    ]);
  }
  const csv = '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="libro-de-ventas-${p.key}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
