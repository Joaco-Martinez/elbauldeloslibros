import { books, getBook } from '@/data/books';
import { ABANDONED_AFTER_MS, cartStore } from '@/lib/abandonedCarts';
import { CANALES, type Canal } from '@/lib/canales';
import { CANALES_DE_PLATAFORMA, diaDe, hoy, type Plataforma } from '@/lib/finanzas/datos';
import { diasEntre, resumen, sumarDias, type Datos, type Periodo, type Resumen, type Rotacion, type Venta } from '@/lib/finanzas/metricas';
import { orderStore } from '@/lib/orderStore';
import { baulesConSaldo } from '@/lib/regalos';
import { getStockMap } from '@/lib/stock';

/**
 * Reportes extra del panel de Números, inspirados en los de las plataformas grandes:
 * mes en curso con meta y punto de equilibrio, caja, qué reponer, ganancia por canal,
 * clientes que vuelven, carritos abandonados, libros que se compran juntos y cuándo se vende.
 */

const enRango = (fecha: string, r: { desde: string; hasta: string }) => fecha >= r.desde && fecha <= r.hasta;
const sinMayorista = (v: Venta) => v.canal !== 'mayorista';
/** Libros sueltos: sin mayoristas ni sagas ni sagas (tienen otro margen por libro). */
const suelta = (v: Venta) => sinMayorista(v) && !v.saga;

// ── 1. El mes en curso: meta, proyección y punto de equilibrio ───────────────────

export interface MesEnCurso {
  ym: string;
  dia: number;
  diasDelMes: number;
  facturacion: number;
  gananciaNeta: number;
  /** Libros vendidos en el mes, sin mayoristas ni sagas. */
  libros: number;
  /** Margen bruto del mes, mayoristas incluidos (lo que tenés para pagar los gastos). */
  margenMes: number;
  meta: number;
  /** Facturación a fin de mes si sigue este ritmo. */
  proyeccion: number;
  /** Ganancia neta a fin de mes si sigue este ritmo (los gastos fijos se cuentan una sola vez, no se proyectan). */
  proyeccionNeta: number;
  /** Libros (sin mayoristas ni sagas, al margen promedio) que faltan para llegar a la meta de ganancia. */
  librosParaMeta: number | null;
  gastosFijos: number;
  /** De dónde salen los gastos fijos: cargados en Ajustes o sumados de Servicios. */
  fijosDe: 'ajustes' | 'servicios';
  /** Lo que te queda por libro vendido (margen bruto promedio de los últimos 90 días, sin mayoristas ni sagas). */
  margenPorLibro: number;
  /** Libros por mes para cubrir los gastos fijos. */
  librosEquilibrio: number | null;
}

export function mesEnCurso(datos: Datos): MesEnCurso {
  const today = hoy();
  const ym = today.slice(0, 7);
  const dia = +today.slice(8, 10);
  const diasDelMes = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const r = resumen(datos, { desde: `${ym}-01`, hasta: today });

  const hace90 = sumarDias(today, -89);
  const recientes = datos.ventas.filter((v) => suelta(v) && enRango(v.fecha, { desde: hace90, hasta: today }));
  const libros90 = recientes.reduce((s, v) => s + v.libros, 0);
  const margen90 = recientes.reduce((s, v) => s + v.ingresoLibros - v.costoLibros, 0);
  const margenPorLibro = libros90 ? margen90 / libros90 : 0;

  const cargados = datos.ajustes.gastosFijos ?? 0;
  const gastosFijos = cargados > 0 ? cargados : r.gastos.servicios;
  return {
    ym,
    dia,
    diasDelMes,
    facturacion: r.facturacion,
    gananciaNeta: r.gananciaNeta,
    libros: datos.ventas.filter((v) => suelta(v) && enRango(v.fecha, { desde: `${ym}-01`, hasta: today })).reduce((s, v) => s + v.libros, 0),
    margenMes: r.margenBruto,
    meta: datos.ajustes.metaMensual ?? 0,
    proyeccion: dia ? Math.round((r.facturacion / dia) * diasDelMes) : 0,
    proyeccionNeta: dia
      ? Math.round(((r.gananciaNeta + r.gastos.servicios) / dia) * diasDelMes - Math.max(gastosFijos, r.gastos.servicios))
      : 0,
    librosParaMeta:
      (datos.ajustes.metaMensual ?? 0) > 0 && margenPorLibro > 0
        ? Math.max(0, Math.ceil(((datos.ajustes.metaMensual ?? 0) - r.gananciaNeta) / margenPorLibro))
        : null,
    gastosFijos,
    fijosDe: cargados > 0 ? 'ajustes' : 'servicios',
    margenPorLibro,
    librosEquilibrio: margenPorLibro > 0 && gastosFijos > 0 ? Math.ceil(gastosFijos / margenPorLibro) : null,
  };
}

// ── 2. Caja: lo que está por entrar y lo que debés en regalos ────────────────────

export interface Caja {
  porCobrar: { pedidos: number; total: number; transferencia: number; mercadopago: number };
  comprasSinRecibir: { pedidos: number; total: number };
  regalos: { clientes: number; acreditado: number; canjeado: number; disponible: number; pendiente: number };
}

export async function caja(datos: Datos): Promise<Caja> {
  const [orders, baules] = await Promise.all([orderStore.list(10_000), baulesConSaldo().catch(() => [])]);
  const esperando = orders.filter((o) => o.status === 'recibido');
  const pendientes = datos.compras.filter((c) => c.estado === 'pedido');
  return {
    porCobrar: {
      pedidos: esperando.length,
      total: esperando.reduce((s, o) => s + o.total, 0),
      transferencia: esperando.filter((o) => o.method !== 'mercadopago').reduce((s, o) => s + o.total, 0),
      mercadopago: esperando.filter((o) => o.method === 'mercadopago').reduce((s, o) => s + o.total, 0),
    },
    comprasSinRecibir: {
      pedidos: pendientes.length,
      total: pendientes.reduce((s, c) => s + c.lineas.reduce((a, l) => a + l.qty * l.unitCost, 0), 0),
    },
    regalos: {
      clientes: baules.filter((b) => b.baul.disponible > 0).length,
      acreditado: baules.reduce((s, b) => s + b.baul.sumado, 0),
      canjeado: baules.reduce((s, b) => s + b.baul.canjeado, 0),
      disponible: baules.reduce((s, b) => s + b.baul.disponible, 0),
      pendiente: baules.reduce((s, b) => s + b.baul.pendiente, 0),
    },
  };
}

// ── 3. Qué reponer ───────────────────────────────────────────────────────────────

export interface Reponer {
  id: string;
  title: string;
  stock: number;
  vendidos30: number;
  vendidos90: number;
  ultimaVenta: string;
  /** Margen promedio por unidad en las ventas de los últimos 90 días. */
  margenUnidad: number;
  /** null = sin stock; si no, días que le quedan al ritmo de 90 días. */
  cobertura: number | null;
}

/** Libros sin stock que se vendieron en los últimos 90 días, y los que se acaban en menos de 3 semanas. */
export async function reponer(datos: Datos, rot: Rotacion[]): Promise<Reponer[]> {
  const stock = await getStockMap();
  const today = hoy();
  const info = new Map<string, { v30: number; v90: number; ultima: string; margen: number }>();
  for (const v of datos.ventas) {
    if (!sinMayorista(v)) continue;
    const dias = diasEntre(v.fecha, today);
    if (dias >= 90) continue;
    for (const l of v.lineas) {
      if (!getBook(l.id)) continue;
      const i = info.get(l.id) ?? { v30: 0, v90: 0, ultima: v.fecha, margen: 0 };
      i.v90 += l.qty;
      if (dias < 30) i.v30 += l.qty;
      if (v.fecha > i.ultima) i.ultima = v.fecha;
      i.margen += l.ingreso - l.costo;
      info.set(l.id, i);
    }
  }
  const out: Reponer[] = [];
  for (const b of books) {
    const i = info.get(b.id);
    if (!i) continue;
    const units = stock[b.id];
    if (units === null || units === undefined) continue; // sin control de stock
    const r = rot.find((x) => x.id === b.id);
    const agotado = units <= 0;
    const seAcaba = !agotado && r?.cobertura !== null && r?.cobertura !== undefined && r.cobertura <= 21;
    if (!agotado && !seAcaba) continue;
    out.push({
      id: b.id,
      title: b.formato ? `${b.title} (${b.formato.toLowerCase()})` : b.title,
      stock: Math.max(0, units),
      vendidos30: i.v30,
      vendidos90: i.v90,
      ultimaVenta: i.ultima,
      margenUnidad: i.v90 ? i.margen / i.v90 : 0,
      cobertura: agotado ? null : (r?.cobertura ?? null),
    });
  }
  return out.sort((a, b) => b.vendidos90 - a.vendidos90 || b.margenUnidad - a.margenUnidad);
}

// ── 4. Ganancia por canal (después de publicidad y comisiones) ───────────────────

export interface CanalGanancia {
  key: Canal;
  label: string;
  pedidos: number;
  facturacion: number;
  margen: number;
  comisiones: number;
  publicidad: number;
  ganancia: number;
  /** Publicidad ÷ pedidos del canal (null si no hubo publicidad). */
  costoPorVenta: number | null;
}

export function gananciaPorCanal(datos: Datos, r: { desde: string; hasta: string }, res: Resumen): CanalGanancia[] {
  const ventas = datos.ventas.filter((v) => enRango(v.fecha, r));
  const filas = new Map<Canal, CanalGanancia>();
  for (const v of ventas) {
    const f = filas.get(v.canal) ?? {
      key: v.canal,
      label: CANALES[v.canal],
      pedidos: 0,
      facturacion: 0,
      margen: 0,
      comisiones: 0,
      publicidad: 0,
      ganancia: 0,
      costoPorVenta: null,
    };
    f.pedidos += 1;
    f.facturacion += v.total;
    f.margen += v.ingresoLibros - v.costoLibros;
    f.comisiones += v.comision;
    filas.set(v.canal, f);
  }
  // La publicidad de cada plataforma se reparte entre sus canales según lo que facturó cada uno.
  for (const pl of res.porPlataforma) {
    const canales = CANALES_DE_PLATAFORMA[pl.key as Plataforma].filter((c) => filas.has(c));
    const base = canales.reduce((s, c) => s + filas.get(c)!.facturacion, 0);
    for (const c of canales) {
      const f = filas.get(c)!;
      f.publicidad += base ? (pl.gasto * f.facturacion) / base : pl.gasto / canales.length;
    }
  }
  for (const f of filas.values()) {
    f.ganancia = f.margen - f.comisiones - f.publicidad;
    f.costoPorVenta = f.publicidad > 0 ? f.publicidad / f.pedidos : null;
  }
  return [...filas.values()].sort((a, b) => b.ganancia - a.ganancia);
}

// ── 5. Clientes que vuelven ──────────────────────────────────────────────────────

export interface Cliente {
  key: string;
  nombre: string;
  pedidos: number;
  total: number;
  primera: string;
  ultima: string;
}

export interface Clientes {
  total: number;
  recurrentes: number;
  /** % de clientes con 2 compras o más. */
  tasa: number;
  /** % de la facturación que viene de clientes recurrentes. */
  facturacionRecurrentes: number;
  /** Lo que gastó en promedio cada cliente (todas sus compras). */
  valorPorCliente: number;
  enPeriodo: { nuevos: number; volvieron: number };
  top: Cliente[];
}

export function clientes(datos: Datos, p: Periodo): Clientes {
  const map = new Map<string, Cliente>();
  for (const v of [...datos.ventas].reverse()) {
    if (!v.clienteKey || !sinMayorista(v)) continue;
    const c = map.get(v.clienteKey) ?? { key: v.clienteKey, nombre: v.cliente, pedidos: 0, total: 0, primera: v.fecha, ultima: v.fecha };
    c.pedidos += 1;
    c.total += v.total;
    if (v.fecha < c.primera) c.primera = v.fecha;
    if (v.fecha > c.ultima) c.ultima = v.fecha;
    map.set(v.clienteKey, c);
  }
  const todos = [...map.values()];
  const rec = todos.filter((c) => c.pedidos >= 2);
  const totalFact = todos.reduce((s, c) => s + c.total, 0);
  const enP = new Set(datos.ventas.filter((v) => v.clienteKey && enRango(v.fecha, p)).map((v) => v.clienteKey!));
  let nuevos = 0;
  let volvieron = 0;
  for (const k of enP) {
    const c = map.get(k);
    if (!c) continue;
    if (c.primera >= p.desde) nuevos += 1;
    else volvieron += 1;
  }
  return {
    total: todos.length,
    recurrentes: rec.length,
    tasa: todos.length ? rec.length / todos.length : 0,
    facturacionRecurrentes: totalFact ? rec.reduce((s, c) => s + c.total, 0) / totalFact : 0,
    valorPorCliente: todos.length ? totalFact / todos.length : 0,
    enPeriodo: { nuevos, volvieron },
    top: todos.sort((a, b) => b.total - a.total).slice(0, 10),
  };
}

// ── 6. Carritos abandonados ──────────────────────────────────────────────────────

export interface Carritos {
  abandonados: number;
  valor: number;
  contactados: number;
  /** Pedidos de la web (de cualquier estado) en el período. */
  pedidosWeb: number;
  /** De cada 100 que completaron sus datos en el checkout, cuántos hicieron el pedido. */
  conversionCheckout: number | null;
  libros: { id: string; title: string; veces: number }[];
}

export async function carritos(p: { desde: string; hasta: string }): Promise<Carritos> {
  const [lista, orders] = await Promise.all([cartStore.list().catch(() => []), orderStore.list(10_000)]);
  const now = Date.now();
  const abandonados = lista.filter(
    (c) => now - Date.parse(c.updatedAt) >= ABANDONED_AFTER_MS && enRango(diaDe(c.createdAt), p) && c.items.length > 0,
  );
  const porLibro = new Map<string, number>();
  let valor = 0;
  for (const c of abandonados) {
    for (const it of c.items) {
      const b = getBook(it.id);
      if (!b) continue;
      valor += b.price * it.qty;
      porLibro.set(it.id, (porLibro.get(it.id) ?? 0) + it.qty);
    }
  }
  const pedidosWeb = orders.filter((o) => enRango(diaDe(o.createdAt), p)).length;
  const base = pedidosWeb + abandonados.length;
  return {
    abandonados: abandonados.length,
    valor,
    contactados: abandonados.filter((c) => c.contactedAt || c.emailedAt).length,
    pedidosWeb,
    conversionCheckout: base ? pedidosWeb / base : null,
    libros: [...porLibro.entries()]
      .map(([id, veces]) => ({ id, title: getBook(id)?.title ?? id, veces }))
      .sort((a, b) => b.veces - a.veces)
      .slice(0, 5),
  };
}

// ── 7. Libros que se compran juntos ──────────────────────────────────────────────

export interface Par {
  a: string;
  b: string;
  veces: number;
}

export function compradosJuntos(datos: Datos): Par[] {
  const pares = new Map<string, Par>();
  for (const v of datos.ventas) {
    if (!sinMayorista(v)) continue;
    const ids = [...new Set(v.lineas.map((l) => l.id).filter((id) => getBook(id)))].sort();
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const k = `${ids[i]}|${ids[j]}`;
        const par = pares.get(k) ?? { a: getBook(ids[i])!.title, b: getBook(ids[j])!.title, veces: 0 };
        par.veces += 1;
        pares.set(k, par);
      }
    }
  }
  return [...pares.values()].sort((a, b) => b.veces - a.veces).slice(0, 10);
}

// ── 8. Cuándo se vende ───────────────────────────────────────────────────────────

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export interface Momentos {
  desde: string;
  porDia: { label: string; pedidos: number; facturacion: number }[];
  porHora: { label: string; pedidos: number; facturacion: number }[];
  pedidosConHora: number;
}

/** Últimos 90 días: por día de la semana (todas las ventas menos mayoristas) y por hora (pedidos de la web). */
export function cuandoSeVende(datos: Datos): Momentos {
  const today = hoy();
  const desde = sumarDias(today, -89);
  const porDia = DIAS.map((label) => ({ label, pedidos: 0, facturacion: 0 }));
  const porHora = Array.from({ length: 24 }, (_, h) => ({ label: `${h} h`, pedidos: 0, facturacion: 0 }));
  let pedidosConHora = 0;
  for (const v of datos.ventas) {
    if (!sinMayorista(v) || !enRango(v.fecha, { desde, hasta: today })) continue;
    const d = porDia[new Date(`${v.fecha}T12:00:00Z`).getUTCDay()];
    d.pedidos += 1;
    d.facturacion += v.total;
    if (v.hora !== undefined) {
      porHora[v.hora].pedidos += 1;
      porHora[v.hora].facturacion += v.total;
      pedidosConHora += 1;
    }
  }
  // Lunes primero.
  return { desde, porDia: [...porDia.slice(1), porDia[0]], porHora, pedidosConHora };
}
