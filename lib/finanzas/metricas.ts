import { books, getBook, getCategory } from '@/data/books';
import { loadCatalog } from '@/lib/catalog';
import { CANALES, canalDeOrigen, esPago, type Canal } from '@/lib/canales';
import { costoEstimado, getCostMap } from '@/lib/finanzas/costos';
import {
  CANALES_DE_PLATAFORMA,
  CATEGORIAS_GASTO,
  comprasStore,
  diaDe,
  gastosStore,
  getAjustes,
  hoy,
  PLATAFORMAS,
  stockHistStore,
  ventasStore,
  type Ajustes,
  type CategoriaGasto,
  type Compra,
  type Gasto,
  type Pago,
  type Plataforma,
  type FotoStock,
} from '@/lib/finanzas/datos';
import type { Order } from '@/lib/orderTypes';
import { orderStore } from '@/lib/orderStore';
import { getStockMap } from '@/lib/stock';

// ── Una sola lista de ventas: pedidos de la web + ventas cargadas a mano ─────────

export interface LineaUnificada {
  id: string;
  title: string;
  qty: number;
  /** Lo que entró por esta línea (ya con descuentos repartidos). */
  ingreso: number;
  costo: number;
}

export interface Venta {
  id: string;
  fecha: string;
  fuente: 'web' | 'manual';
  canal: Canal;
  /** Llegó por un anuncio pago (utm_medium=cpc/paid…). */
  porAnuncio: boolean;
  pago: Pago;
  cliente: string;
  provincia?: string;
  lineas: LineaUnificada[];
  libros: number;
  ingresoLibros: number;
  envioCobrado: number;
  /** Lo que pagó el cliente. */
  total: number;
  costoLibros: number;
  comision: number;
  /** Algún costo es estimado (precio / 1,7) porque no estaba cargado. */
  costoEstimado: boolean;
  href: string;
  /** Venta a mano cuyo cliente ya dejó su opinión. */
  opinada?: boolean;
  /** Saga completa despachada por el proveedor (ver VentaManual.saga). */
  saga?: boolean;
  /** Regalos que se le acreditaron al cliente de una venta a mano. */
  regalo?: { email: string; monto: number };
  /** Para reconocer al mismo cliente en otra compra (email en la web, nombre o @usuario a mano). */
  clienteKey?: string;
  /** Hora en que se hizo el pedido (Argentina, 0-23). Solo pedidos de la web. */
  hora?: number;
}

const HORA_AR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: 'numeric', hourCycle: 'h23' });
/** "Juan Pérez", "@juan.perez " → "juan perez" (sin tildes ni @). */
export const normCliente = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[._]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const VENDIDO = new Set(['pago_confirmado', 'preparando', 'enviado', 'entregado']);

/** Día en que se cobró (confirmación del pago) o, si no figura, el día del pedido. */
function fechaDePedido(o: Order) {
  const pago = o.history.find((h) => h.status === 'pago_confirmado');
  return diaDe(pago?.at ?? o.createdAt);
}

function ventaDePedido(o: Order, costos: Record<string, number>, ajustes: Ajustes): Venta {
  const canjeEnvio = o.canje?.id === 'envio' ? o.canje.descuento : 0;
  const canjeLibros = o.canje && o.canje.id !== 'envio' ? o.canje.descuento : 0;
  const envioCobrado = Math.max(0, (o.shippingCost ?? 0) - canjeEnvio);
  const ingresoLibros = o.subtotal - o.discount - canjeLibros;
  let estimado = false;
  const lineas = o.lines.map((l) => {
    let unit = l.unitCost ?? costos[l.id];
    if (!unit) {
      const book = getBook(l.id);
      unit = book ? costoEstimado(book) : Math.round(l.unitPrice / 1.87);
      estimado = true;
    }
    return {
      id: l.id,
      title: l.title,
      qty: l.qty,
      ingreso: o.subtotal ? Math.round((l.subtotal / o.subtotal) * ingresoLibros) : 0,
      costo: unit * l.qty,
    };
  });
  return {
    id: o.id,
    fecha: fechaDePedido(o),
    fuente: 'web',
    canal: o.canal ?? canalDeOrigen(o.origen),
    porAnuncio: esPago(o.origen),
    pago: o.method,
    cliente: o.customer.nombre,
    provincia: o.customer.provincia,
    lineas,
    libros: o.lines.reduce((n, l) => n + l.qty, 0),
    ingresoLibros,
    envioCobrado,
    total: o.total,
    costoLibros: lineas.reduce((s, l) => s + l.costo, 0),
    comision: o.method === 'mercadopago' ? Math.round((o.total * ajustes.comisionMP) / 100) : 0,
    costoEstimado: estimado,
    href: `/admin/pedidos/${o.id}`,
    clienteKey: o.customer.email ? `mail:${o.customer.email.trim().toLowerCase()}` : undefined,
    hora: Number(HORA_AR.format(new Date(o.createdAt))) % 24,
  };
}

export interface Datos {
  ventas: Venta[];
  gastos: Gasto[];
  compras: Compra[];
  ajustes: Ajustes & { cargados: boolean };
}

/** Todo lo que necesita el panel, leído una sola vez. */
export async function cargarDatos(): Promise<Datos> {
  await loadCatalog();
  const [orders, manuales, gastos, compras, costos, ajustes] = await Promise.all([
    orderStore.list(10_000),
    ventasStore.all(),
    gastosStore.all(),
    comprasStore.all(),
    getCostMap(),
    getAjustes(),
  ]);
  const ventas: Venta[] = orders.filter((o) => VENDIDO.has(o.status)).map((o) => ventaDePedido(o, costos, ajustes));
  for (const v of Object.values(manuales)) {
    const ingresoLibros = v.lineas.reduce((s, l) => s + l.unitPrice * l.qty, 0);
    const total = ingresoLibros + v.envioCobrado;
    ventas.push({
      id: v.id,
      fecha: v.fecha,
      fuente: 'manual',
      canal: v.canal,
      porAnuncio: false,
      pago: v.pago,
      cliente: v.cliente || '—',
      lineas: v.lineas.map((l) => ({ id: l.id, title: l.title, qty: l.qty, ingreso: l.unitPrice * l.qty, costo: l.unitCost * l.qty })),
      libros: v.lineas.reduce((n, l) => n + l.qty, 0),
      ingresoLibros,
      envioCobrado: v.envioCobrado,
      total,
      costoLibros: v.lineas.reduce((s, l) => s + l.unitCost * l.qty, 0),
      comision: v.pago === 'mercadopago' ? Math.round((total * ajustes.comisionMP) / 100) : 0,
      costoEstimado: false,
      href: `/admin/ventas#${v.id}`,
      opinada: Boolean(v.reviewedAt),
      regalo: v.regalo,
      saga: v.saga,
      clienteKey: v.cliente && v.canal !== 'mayorista' && normCliente(v.cliente) ? `nom:${normCliente(v.cliente)}` : undefined,
    });
  }
  ventas.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
  return {
    ventas,
    gastos: Object.values(gastos).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    compras: Object.values(compras).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    ajustes,
  };
}

// ── Períodos ─────────────────────────────────────────────────────────────────────

export interface Periodo {
  /** Valor del parámetro ?p= */
  key: string;
  label: string;
  desde: string;
  hasta: string;
  /** Período anterior del mismo largo (para comparar). */
  anterior: { desde: string; hasta: string };
  /** Agrupar el gráfico por día o por mes. */
  paso: 'dia' | 'mes';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const toUTC = (ymd: string) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10);
export const sumarDias = (ymd: string, n: number) => fromUTC(toUTC(ymd) + n * 86_400_000);
export const diasEntre = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
const finDeMes = (ym: string) => fromUTC(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0));
export const mesAnterior = (ym: string) => fromUTC(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 2, 1)).slice(0, 7);
export const nombreMes = (ym: string, corto = false) => {
  const m = MESES[+ym.slice(5, 7) - 1];
  return corto ? `${m.slice(0, 3)} ${ym.slice(2, 4)}` : `${m} ${ym.slice(0, 4)}`;
};

export function periodo(key: string | undefined): Periodo {
  const today = hoy();
  const ym = today.slice(0, 7);
  if (key && /^\d{4}-\d{2}$/.test(key)) {
    const desde = `${key}-01`;
    const hasta = key === ym ? today : finDeMes(key);
    const prev = mesAnterior(key);
    const prevHasta = key === ym ? sumarDias(`${prev}-01`, diasEntre(desde, hasta)) : finDeMes(prev);
    return { key, label: nombreMes(key), desde, hasta, anterior: { desde: `${prev}-01`, hasta: prevHasta }, paso: 'dia' };
  }
  if (key && /^\d{4}$/.test(key)) {
    const desde = `${key}-01-01`;
    const hasta = key === today.slice(0, 4) ? today : `${key}-12-31`;
    const largo = diasEntre(desde, hasta);
    const pDesde = `${+key - 1}-01-01`;
    return { key, label: `Año ${key}`, desde, hasta, anterior: { desde: pDesde, hasta: sumarDias(pDesde, largo) }, paso: 'mes' };
  }
  const n = key === '7d' ? 7 : key === '90d' ? 90 : 30;
  const desde = sumarDias(today, -(n - 1));
  return {
    key: `${n}d`,
    label: `Últimos ${n} días`,
    desde,
    hasta: today,
    anterior: { desde: sumarDias(desde, -n), hasta: sumarDias(desde, -1) },
    paso: 'dia',
  };
}

const enRango = (fecha: string, r: { desde: string; hasta: string }) => fecha >= r.desde && fecha <= r.hasta;

// ── Resumen de un período ────────────────────────────────────────────────────────

export interface Fila {
  key: string;
  label: string;
  pedidos: number;
  libros: number;
  facturacion: number;
  margen: number;
}

export interface Resumen {
  pedidos: number;
  libros: number;
  facturacion: number;
  ingresoLibros: number;
  envioCobrado: number;
  costoLibros: number;
  margenBruto: number;
  comisiones: number;
  packaging: number;
  gastos: Record<CategoriaGasto, number>;
  /** Flete de las compras de libros (va dentro de gastos.fletes). */
  fletesCompras: number;
  totalGastos: number;
  gananciaNeta: number;
  ticketMedio: number;
  librosPorPedido: number;
  publicidad: number;
  roas: number | null;
  costoEstimado: boolean;
  porCanal: Fila[];
  /** Libros sueltos (web y a mano), sagas y mayoristas, de mayor a menor margen. */
  porTipo: Fila[];
  /** Todo menos mayoristas: es lo que puede traer la publicidad. */
  tienda: { pedidos: number; facturacion: number; margen: number };
  /** Cuánto vende la tienda (sin mayoristas) por cada $ 1 de publicidad. */
  roasTienda: number | null;
  /** Cuánto tiene que volver por cada $ 1 de publicidad para no perder, con el margen de la tienda. */
  roasMinimo: number | null;
  porPago: Fila[];
  porLibro: (Fila & { id: string })[];
  porGenero: Fila[];
  porProvincia: Fila[];
  porPlataforma: { key: Plataforma; label: string; gasto: number; ventas: number; roas: number | null }[];
  /** Ventas que llegaron por anuncios (utm de pago). */
  ventasPorAnuncio: number;
}

function agrupar(ventas: Venta[], keyOf: (v: Venta) => { key: string; label: string } | null): Fila[] {
  const map = new Map<string, Fila>();
  for (const v of ventas) {
    const k = keyOf(v);
    if (!k) continue;
    const f = map.get(k.key) ?? { ...k, pedidos: 0, libros: 0, facturacion: 0, margen: 0 };
    f.pedidos += 1;
    f.libros += v.libros;
    f.facturacion += v.total;
    f.margen += v.ingresoLibros - v.costoLibros;
    map.set(k.key, f);
  }
  return [...map.values()].sort((a, b) => b.facturacion - a.facturacion);
}

export function resumen(datos: Datos, r: { desde: string; hasta: string }): Resumen {
  const ventas = datos.ventas.filter((v) => enRango(v.fecha, r));
  const gastosP = datos.gastos.filter((g) => enRango(g.fecha, r));
  const comprasP = datos.compras.filter((c) => enRango(c.fecha, r));

  const sum = (f: (v: Venta) => number) => ventas.reduce((s, v) => s + f(v), 0);
  const pedidos = ventas.length;
  const libros = sum((v) => v.libros);
  const facturacion = sum((v) => v.total);
  const ingresoLibros = sum((v) => v.ingresoLibros);
  const envioCobrado = sum((v) => v.envioCobrado);
  const costoLibros = sum((v) => v.costoLibros);
  const comisiones = sum((v) => v.comision);
  const packaging = ventas.filter((v) => v.fuente === 'web').length * datos.ajustes.packagingPorPedido;

  const gastos = Object.fromEntries(Object.keys(CATEGORIAS_GASTO).map((k) => [k, 0])) as Record<CategoriaGasto, number>;
  for (const g of gastosP) gastos[g.categoria] += g.monto;
  const fletesCompras = comprasP.reduce((s, c) => s + c.flete, 0);
  gastos.fletes += fletesCompras;
  gastos.packaging += packaging;
  gastos.comisiones += comisiones;
  const totalGastos = Object.values(gastos).reduce((s, n) => s + n, 0);
  const margenBruto = ingresoLibros - costoLibros;

  const porLibroMap = new Map<string, Fila & { id: string }>();
  const porGeneroMap = new Map<string, Fila>();
  for (const v of ventas) {
    for (const l of v.lineas) {
      const f = porLibroMap.get(l.id) ?? { id: l.id, key: l.id, label: l.title, pedidos: 0, libros: 0, facturacion: 0, margen: 0 };
      f.pedidos += 1;
      f.libros += l.qty;
      f.facturacion += l.ingreso;
      f.margen += l.ingreso - l.costo;
      porLibroMap.set(l.id, f);
      const cat = getBook(l.id)?.category;
      const gk = cat ?? 'otros';
      const g = porGeneroMap.get(gk) ?? { key: gk, label: cat ? getCategory(cat).label : 'Otros', pedidos: 0, libros: 0, facturacion: 0, margen: 0 };
      g.libros += l.qty;
      g.facturacion += l.ingreso;
      g.margen += l.ingreso - l.costo;
      porGeneroMap.set(gk, g);
    }
  }

  const publicidad = gastos.publicidad;
  const deTienda = ventas.filter((v) => v.canal !== 'mayorista');
  const tienda = {
    pedidos: deTienda.length,
    facturacion: deTienda.reduce((s, v) => s + v.total, 0),
    margen: deTienda.reduce((s, v) => s + v.ingresoLibros - v.costoLibros, 0),
  };
  const porPlataforma = (Object.keys(PLATAFORMAS) as Plataforma[])
    .map((p) => {
      const gasto = gastosP.filter((g) => g.categoria === 'publicidad' && (g.plataforma ?? 'otra') === p).reduce((s, g) => s + g.monto, 0);
      const canales = CANALES_DE_PLATAFORMA[p];
      const vts = ventas.filter((v) => canales.includes(v.canal)).reduce((s, v) => s + v.total, 0);
      return { key: p, label: PLATAFORMAS[p], gasto, ventas: vts, roas: gasto > 0 ? vts / gasto : null };
    })
    .filter((p) => p.gasto > 0);

  return {
    pedidos,
    libros,
    facturacion,
    ingresoLibros,
    envioCobrado,
    costoLibros,
    margenBruto,
    comisiones,
    packaging,
    gastos,
    fletesCompras,
    totalGastos,
    gananciaNeta: margenBruto + envioCobrado - totalGastos,
    ticketMedio: pedidos ? facturacion / pedidos : 0,
    librosPorPedido: pedidos ? libros / pedidos : 0,
    publicidad,
    roas: publicidad > 0 ? facturacion / publicidad : null,
    costoEstimado: ventas.some((v) => v.costoEstimado),
    porTipo: agrupar(ventas, (v) =>
      v.canal === 'mayorista' ? { key: 'mayorista', label: 'Mayoristas' } : v.saga ? { key: 'saga', label: 'Sagas' } : { key: 'suelto', label: 'Libros sueltos' },
    ).sort((a, b) => b.margen - a.margen),
    tienda,
    roasTienda: publicidad > 0 ? tienda.facturacion / publicidad : null,
    roasMinimo: tienda.margen > 0 ? tienda.facturacion / tienda.margen : null,
    porCanal: agrupar(ventas, (v) => ({ key: v.canal, label: CANALES[v.canal] })),
    porPago: agrupar(ventas, (v) => ({ key: v.pago, label: v.pago === 'mercadopago' ? 'Mercado Pago' : v.pago[0].toUpperCase() + v.pago.slice(1) })),
    porLibro: [...porLibroMap.values()].sort((a, b) => b.libros - a.libros || b.facturacion - a.facturacion),
    porGenero: [...porGeneroMap.values()].sort((a, b) => b.facturacion - a.facturacion),
    porProvincia: agrupar(ventas, (v) => (v.provincia ? { key: v.provincia, label: v.provincia } : null)),
    porPlataforma,
    ventasPorAnuncio: ventas.filter((v) => v.porAnuncio).reduce((s, v) => s + v.total, 0),
  };
}

// ── Series para los gráficos ─────────────────────────────────────────────────────

export interface Punto {
  key: string;
  label: string;
  facturacion: number;
  margenBruto: number;
  gananciaNeta: number;
  pedidos: number;
  ticketMedio: number;
  publicidad: number;
}

function punto(datos: Datos, key: string, label: string, r: { desde: string; hasta: string }): Punto {
  const s = resumen(datos, r);
  return {
    key,
    label,
    facturacion: s.facturacion,
    margenBruto: s.margenBruto,
    gananciaNeta: s.gananciaNeta,
    pedidos: s.pedidos,
    ticketMedio: s.ticketMedio,
    publicidad: s.publicidad,
  };
}

/** Un punto por día del período (o por mes si es un año). */
export function serie(datos: Datos, p: Periodo): Punto[] {
  const out: Punto[] = [];
  if (p.paso === 'mes') {
    for (let ym = p.desde.slice(0, 7); ym <= p.hasta.slice(0, 7); ym = sumarDias(finDeMes(ym), 1).slice(0, 7)) {
      out.push(punto(datos, ym, nombreMes(ym, true), { desde: `${ym}-01`, hasta: finDeMes(ym) }));
    }
    return out;
  }
  for (let d = p.desde; d <= p.hasta; d = sumarDias(d, 1)) out.push(punto(datos, d, `${+d.slice(8, 10)}/${+d.slice(5, 7)}`, { desde: d, hasta: d }));
  return out;
}

/** Últimos 12 meses (incluye el actual). */
export function ultimosMeses(datos: Datos, n = 12): Punto[] {
  const meses: string[] = [];
  let ym = hoy().slice(0, 7);
  for (let i = 0; i < n; i++) {
    meses.unshift(ym);
    ym = mesAnterior(ym);
  }
  return meses.map((m) => punto(datos, m, nombreMes(m, true), { desde: `${m}-01`, hasta: finDeMes(m) }));
}

// ── Stock: libros sin rotar y evolución ──────────────────────────────────────────

export interface Rotacion {
  id: string;
  title: string;
  stock: number;
  costo: number;
  capital: number;
  vendidos30: number;
  vendidos90: number;
  ultimaVenta: string | null;
  diasSinVender: number | null;
  /** Días que dura el stock al ritmo de los últimos 90 días (null = no se vende). */
  cobertura: number | null;
}

export async function rotacion(datos: Datos): Promise<{ libros: Rotacion[]; unidades: number; capital: number }> {
  const [stock, costos] = await Promise.all([getStockMap(), getCostMap()]);
  const today = hoy();
  const ultima = new Map<string, string>();
  const v30 = new Map<string, number>();
  const v90 = new Map<string, number>();
  for (const v of datos.ventas) {
    const dias = diasEntre(v.fecha, today);
    for (const l of v.lineas) {
      if (!ultima.has(l.id) || ultima.get(l.id)! < v.fecha) ultima.set(l.id, v.fecha);
      if (dias < 30) v30.set(l.id, (v30.get(l.id) ?? 0) + l.qty);
      if (dias < 90) v90.set(l.id, (v90.get(l.id) ?? 0) + l.qty);
    }
  }
  const libros: Rotacion[] = books.flatMap((b) => {
    const units = stock[b.id];
    if (units === null || units === undefined || units <= 0) return [];
    const costo = costos[b.id] ?? costoEstimado(b);
    const last = ultima.get(b.id) ?? null;
    const ritmo = (v90.get(b.id) ?? 0) / 90;
    return [
      {
        id: b.id,
        title: b.formato ? `${b.title} (${b.formato.toLowerCase()})` : b.title,
        stock: units,
        costo,
        capital: units * costo,
        vendidos30: v30.get(b.id) ?? 0,
        vendidos90: v90.get(b.id) ?? 0,
        ultimaVenta: last,
        diasSinVender: last ? diasEntre(last, today) : null,
        cobertura: ritmo > 0 ? Math.round(units / ritmo) : null,
      },
    ];
  });
  // Primero lo que más plata tiene parada sin venderse.
  libros.sort((a, b) => (b.diasSinVender ?? 9999) - (a.diasSinVender ?? 9999) || b.capital - a.capital);
  return { libros, unidades: libros.reduce((s, l) => s + l.stock, 0), capital: libros.reduce((s, l) => s + l.capital, 0) };
}

/** Guarda la foto del stock de hoy (una por día). La llaman el cron diario y el panel al abrirse. */
export async function fotoStockDeHoy() {
  const dia = hoy();
  if (await stockHistStore.get(dia)) return false;
  const stock = await getStockMap();
  const foto = Object.fromEntries(Object.entries(stock).filter((e): e is [string, number] => typeof e[1] === 'number'));
  await stockHistStore.set(dia, foto);
  return true;
}

/**
 * Stock día por día de los últimos `dias` días.
 * Los días con foto guardada usan la foto. Los anteriores se reconstruyen hacia atrás desde la primera foto
 * (o el stock de hoy): se suman las ventas y se restan las compras recibidas de cada día.
 * Los ajustes a mano en /admin/stock no quedan registrados, así que lo reconstruido es aproximado.
 */
export async function evolucionStock(
  datos: Datos,
  dias = 90,
): Promise<{ fecha: string; unidades: number; capital: number; reconstruido: boolean }[]> {
  const [hist, costos, stockHoy] = await Promise.all([stockHistStore.all(), getCostMap(), getStockMap()]);
  const today = hoy();
  const desde = sumarDias(today, -dias);
  const valor = (foto: FotoStock) => {
    let unidades = 0;
    let capital = 0;
    for (const [id, u] of Object.entries(foto)) {
      const book = getBook(id);
      unidades += u;
      capital += u * (costos[id] ?? (book ? costoEstimado(book) : 0));
    }
    return { unidades, capital };
  };

  // Movimientos por día: + vendido (vuelve hacia atrás), − recibido.
  const mov = new Map<string, Map<string, number>>();
  const add = (fecha: string, id: string, n: number) => {
    const m = mov.get(fecha) ?? new Map<string, number>();
    m.set(id, (m.get(id) ?? 0) + n);
    mov.set(fecha, m);
  };
  for (const v of datos.ventas) for (const l of v.lineas) add(v.fecha, l.id, l.qty);
  for (const c of datos.compras) if (c.estado === 'recibido') for (const l of c.lineas) add(c.recibidoEl ?? c.fecha, l.id, -l.qty);

  const fechasFoto = Object.keys(hist).sort();
  const primera = fechasFoto[0];
  let actual: FotoStock = primera
    ? { ...hist[primera] }
    : Object.fromEntries(Object.entries(stockHoy).filter((e): e is [string, number] => typeof e[1] === 'number'));
  const inicio = primera ?? today;

  const out: { fecha: string; unidades: number; capital: number; reconstruido: boolean }[] = [];
  // Hacia atrás desde la primera foto.
  for (let d = inicio; d >= desde; d = sumarDias(d, -1)) {
    if (d !== inicio) out.unshift({ fecha: d, ...valor(actual), reconstruido: true });
    // Antes de este día había lo de este día + lo que se vendió este día − lo que entró este día.
    for (const [id, n] of mov.get(d) ?? []) if (id in actual) actual[id] = Math.max(0, actual[id] + n);
  }
  // Desde la primera foto en adelante: fotos reales.
  for (const f of fechasFoto) if (f >= desde) out.push({ fecha: f, ...valor(hist[f]), reconstruido: false });
  if (!primera) out.push({ fecha: today, ...valor(actual), reconstruido: false });
  return out;
}
