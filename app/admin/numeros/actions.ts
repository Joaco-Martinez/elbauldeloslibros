'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { fullTitle, getBook } from '@/data/books';
import { isAdmin } from '@/lib/adminAuth';
import { isCanal } from '@/lib/canales';
import { loadCatalog } from '@/lib/catalog';
import { costoDe, getCostMap, setCosto } from '@/lib/finanzas/costos';
import {
  comprasStore,
  gastosStore,
  isCategoriaGasto,
  isPago,
  isPlataforma,
  newId,
  SAGAS_VENTA,
  isSagaVenta,
  saveAjustes,
  ventasStore,
  YMD_RE,
  type Compra,
  type LineaCompra,
  type LineaVenta,
} from '@/lib/finanzas/datos';
import { orderStore } from '@/lib/orderStore';
import { acreditarRegaloVenta, type RegaloVentaResult } from '@/lib/regalosVenta';
import { absoluteUrl } from '@/lib/seo';
import { adjustStock } from '@/lib/stock';

export interface FinState {
  ok?: boolean;
  error?: string;
  message?: string;
}

const SESION = { error: 'Tu sesión venció. Volvé a entrar.' };
const txt = (f: FormData, k: string, max = 200) => String(f.get(k) ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
/** "15.000", "$ 15000" → 15000 */
const pesos = (f: FormData, k: string) => {
  const raw = String(f.get(k) ?? '').replace(/[$\s.]/g, '').replace(',', '.');
  if (raw === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : NaN;
};

/** Líneas que arma el formulario (components/admin/finanzas/LineasEditor.tsx) en JSON. */
function parseLineas(f: FormData): { id: string; qty: number; price: number }[] | string {
  let raw: unknown;
  try {
    raw = JSON.parse(String(f.get('lineas') ?? '[]'));
  } catch {
    return 'Revisá los libros.';
  }
  if (!Array.isArray(raw) || raw.length === 0) return 'Agregá al menos un libro.';
  if (raw.length > 60) return 'Demasiados libros en una sola carga.';
  const out: { id: string; qty: number; price: number }[] = [];
  for (const l of raw as Record<string, unknown>[]) {
    const id = String(l.id ?? '');
    const qty = Number(l.qty);
    const price = Math.round(Number(l.price));
    if (!getBook(id)) return 'Hay un libro que no está en el catálogo.';
    if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) return 'Revisá las cantidades.';
    if (!Number.isFinite(price) || price < 0 || price > 5_000_000) return 'Revisá los precios.';
    out.push({ id, qty, price });
  }
  return out;
}

function refrescar() {
  revalidatePath('/admin/numeros');
  revalidatePath('/admin/ventas');
  revalidatePath('/admin/gastos');
  revalidatePath('/admin/compras');
}

// ── Ventas a mano ────────────────────────────────────────────────────────────────

export async function crearVenta(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  await loadCatalog();
  const fecha = txt(f, 'fecha');
  const canal = txt(f, 'canal');
  const pago = txt(f, 'pago');
  const envio = pesos(f, 'envio');
  if (!YMD_RE.test(fecha)) return { error: 'Elegí la fecha.' };
  if (!isCanal(canal)) return { error: 'Elegí el canal.' };
  if (!isPago(pago)) return { error: 'Elegí cómo pagó.' };
  if (Number.isNaN(envio) || envio < 0) return { error: 'Revisá el envío cobrado.' };
  const lineas = parseLineas(f);
  if (typeof lineas === 'string') return { error: lineas };
  const descontar = f.get('descontar') === 'on';

  const costos = await getCostMap();
  const venta = {
    id: newId('V'),
    fecha,
    canal,
    pago,
    cliente: txt(f, 'cliente', 120) || undefined,
    lineas: await Promise.all(
      lineas.map(
        async (l): Promise<LineaVenta> => ({
          id: l.id,
          title: fullTitle(getBook(l.id)!),
          qty: l.qty,
          unitPrice: l.price,
          unitCost: await costoDe(l.id, costos),
        }),
      ),
    ),
    envioCobrado: envio,
    notas: txt(f, 'notas', 500) || undefined,
    descontoStock: descontar,
    createdAt: new Date().toISOString(),
  };
  await ventasStore.set(venta.id, venta);
  if (descontar) {
    for (const l of lineas) await adjustStock(l.id, -l.qty);
    revalidatePath('/', 'layout');
  }
  refrescar();
  const total = venta.lineas.reduce((s, l) => s + l.unitPrice * l.qty, 0) + envio;
  return { ok: true, message: `Venta cargada: ${venta.lineas.reduce((n, l) => n + l.qty, 0)} libro(s) por $ ${total.toLocaleString('es-AR')}.` };
}

/** Líneas de una venta que despacha el proveedor: la última unidad absorbe el redondeo. */
function lineasProveedor(id: string, title: string, cantidad: number, cobrado: number, costo: number): LineaVenta[] {
  const precioU = Math.floor(cobrado / cantidad);
  const costoU = Math.floor(costo / cantidad);
  const ultima = { id, title, qty: 1, unitPrice: cobrado - precioU * (cantidad - 1), unitCost: costo - costoU * (cantidad - 1) };
  if (cantidad === 1) return [ultima];
  if (ultima.unitPrice === precioU && ultima.unitCost === costoU) return [{ ...ultima, qty: cantidad }];
  return [{ id, title, qty: cantidad - 1, unitPrice: precioU, unitCost: costoU }, ultima];
}

/** Saga completa: la despacha el proveedor, así que no toca el stock. Se guarda con el canal por el que se vendió. */
export async function crearSaga(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  const fecha = txt(f, 'fecha');
  const canal = txt(f, 'canal');
  const pago = txt(f, 'pago');
  const cobrado = pesos(f, 'cobrado');
  const costo = pesos(f, 'costo');
  const cual = txt(f, 'saga');
  if (!isSagaVenta(cual)) return { error: 'Recargá la página y elegí qué saga vendiste.' };
  const saga = SAGAS_VENTA[cual];
  if (!YMD_RE.test(fecha)) return { error: 'Elegí la fecha.' };
  if (!isCanal(canal) || canal === 'mayorista') return { error: 'Elegí por dónde la vendiste.' };
  if (!isPago(pago)) return { error: 'Elegí cómo pagó.' };
  if (!Number.isFinite(cobrado) || cobrado <= 0 || cobrado > 5_000_000) return { error: 'Revisá lo que cobraste.' };
  if (!Number.isFinite(costo) || costo <= 0 || costo > 5_000_000) return { error: 'Revisá el costo.' };
  const venta = {
    id: newId('V'),
    fecha,
    canal,
    pago,
    cliente: txt(f, 'cliente', 120) || undefined,
    lineas: lineasProveedor(saga.lineaId, saga.titulo, saga.libros, cobrado, costo),
    envioCobrado: 0,
    notas: txt(f, 'notas', 500) || undefined,
    descontoStock: false,
    saga: true,
    createdAt: new Date().toISOString(),
  };
  await ventasStore.set(venta.id, venta);
  refrescar();
  return { ok: true, message: `Saga ${saga.nombre} cargada: $ ${cobrado.toLocaleString('es-AR')} cobrados, $ ${(cobrado - costo).toLocaleString('es-AR')} de ganancia.` };
}

/** Pasa a "saga" una venta que se había cargado como mayorista, o le cambia el canal a una saga. Los montos no cambian. */
export async function marcarSaga(f: FormData) {
  if (!(await isAdmin())) return;
  const venta = await ventasStore.get(txt(f, 'id', 60));
  const canal = txt(f, 'canal');
  if (!venta || !isCanal(canal) || canal === 'mayorista') return;
  if (venta.canal !== 'mayorista' && !venta.saga) return;
  const suma = (f: (l: LineaVenta) => number) => venta.lineas.reduce((s, l) => s + f(l), 0);
  // Si ya era una saga se respeta cuál es; una mayorista de 5 libros pasa a Los juegos del hambre.
  const saga = Object.values(SAGAS_VENTA).find((s) => s.lineaId === venta.lineas[0]?.id) ?? SAGAS_VENTA.juegos;
  const lineas = lineasProveedor(saga.lineaId, saga.titulo, suma((l) => l.qty), suma((l) => l.unitPrice * l.qty), suma((l) => l.unitCost * l.qty));
  await ventasStore.set(venta.id, { ...venta, canal, saga: true, lineas });
  refrescar();
}

/**
 * Venta mayorista: el proveedor despacha desde su stock, así que no toca el stock propio.
 * Se carga con la facturación y la ganancia; el costo es la diferencia.
 * Para que los montos por unidad queden enteros, la última unidad absorbe el redondeo.
 */
export async function crearVentaMayorista(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  const fecha = txt(f, 'fecha');
  const pago = txt(f, 'pago');
  const cantidad = Number(txt(f, 'cantidad'));
  const facturacion = pesos(f, 'facturacion');
  const ganancia = pesos(f, 'ganancia');
  if (!YMD_RE.test(fecha)) return { error: 'Elegí la fecha.' };
  if (!isPago(pago)) return { error: 'Elegí cómo pagó.' };
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 10_000) return { error: 'Revisá la cantidad de libros.' };
  if (Number.isNaN(facturacion) || facturacion <= 0) return { error: 'Revisá la facturación.' };
  if (Number.isNaN(ganancia) || ganancia < 0 || ganancia > facturacion) return { error: 'Revisá la ganancia.' };

  const lineas = lineasProveedor('mayorista', 'Venta mayorista (despacha el proveedor)', cantidad, facturacion, facturacion - ganancia);

  const venta = {
    id: newId('V'),
    fecha,
    canal: 'mayorista' as const,
    pago,
    cliente: txt(f, 'cliente', 120) || undefined,
    lineas,
    envioCobrado: 0,
    notas: txt(f, 'notas', 500) || undefined,
    descontoStock: false,
    createdAt: new Date().toISOString(),
  };
  await ventasStore.set(venta.id, venta);
  refrescar();
  return {
    ok: true,
    message: `Venta mayorista cargada: ${cantidad} libros, $ ${facturacion.toLocaleString('es-AR')} facturados, $ ${ganancia.toLocaleString('es-AR')} de ganancia.`,
  };
}

/**
 * Link privado para que el cliente de una venta cargada a mano (Facebook, Instagram, WhatsApp…) deje su opinión.
 * La clave se crea la primera vez y después es siempre la misma. Las mayoristas no tienen link.
 */
export async function linkOpinionVenta(id: string): Promise<{ url?: string; error?: string }> {
  if (!(await isAdmin())) return SESION;
  const venta = await ventasStore.get(String(id).slice(0, 60));
  if (!venta) return { error: 'No encontré esa venta.' };
  if (venta.canal === 'mayorista' || venta.saga) return { error: 'Las ventas mayoristas y las sagas no tienen link de opinión.' };
  if (venta.reviewedAt) return { error: 'Este cliente ya dejó su opinión.' };
  let token = venta.opinionToken;
  if (!token) {
    token = randomBytes(18).toString('base64url');
    await ventasStore.set(venta.id, { ...venta, opinionToken: token });
  }
  return { url: absoluteUrl(`/opinion/venta/${encodeURIComponent(venta.id)}?t=${token}`) };
}

/** Le acredita al cliente de una venta a mano sus regalos y le manda el código por mail. */
export async function sumarRegalosVenta(id: string, email: string): Promise<RegaloVentaResult> {
  if (!(await isAdmin())) return SESION;
  await loadCatalog();
  const r = await acreditarRegaloVenta(String(id).slice(0, 60), String(email).slice(0, 200), absoluteUrl('/').replace(/\/$/, ''));
  if (!r.error) refrescar();
  return r;
}

/** Corrige el precio c/u de cada libro de una venta a mano (sin tocar el stock ni el link de opinión). */
export async function corregirPreciosVenta(f: FormData) {
  if (!(await isAdmin())) return;
  const venta = await ventasStore.get(txt(f, 'id', 60));
  if (!venta || venta.canal === 'mayorista' || venta.saga) return;
  const lineas = venta.lineas.map((l, i) => {
    const precio = pesos(f, `precio_${i}`);
    return Number.isFinite(precio) && precio > 0 && precio <= 5_000_000 ? { ...l, unitPrice: precio } : l;
  });
  await ventasStore.set(venta.id, { ...venta, lineas });
  refrescar();
}

export async function borrarVenta(f: FormData) {
  if (!(await isAdmin())) return;
  const id = txt(f, 'id');
  const venta = await ventasStore.get(id);
  if (!venta) return;
  await loadCatalog();
  if (venta.descontoStock) {
    for (const l of venta.lineas) if (getBook(l.id)) await adjustStock(l.id, l.qty);
    revalidatePath('/', 'layout');
  }
  await ventasStore.remove(id);
  refrescar();
}

/** Corrige a mano el canal de un pedido de la web (ej. vino por WhatsApp pero entró directo). */
export async function cambiarCanalPedido(f: FormData) {
  if (!(await isAdmin())) return;
  const order = await orderStore.get(txt(f, 'id'));
  const canal = txt(f, 'canal');
  if (!order) return;
  if (canal === 'auto') delete order.canal;
  else if (isCanal(canal)) order.canal = canal;
  else return;
  await orderStore.save(order);
  refrescar();
}

// ── Gastos ───────────────────────────────────────────────────────────────────────

export async function crearGasto(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  const fecha = txt(f, 'fecha');
  const categoria = txt(f, 'categoria');
  const plataforma = txt(f, 'plataforma');
  const monto = pesos(f, 'monto');
  if (!YMD_RE.test(fecha)) return { error: 'Elegí la fecha.' };
  if (!isCategoriaGasto(categoria)) return { error: 'Elegí la categoría.' };
  if (!Number.isFinite(monto) || monto <= 0 || monto > 100_000_000) return { error: 'Revisá el monto.' };
  if (categoria === 'publicidad' && !isPlataforma(plataforma)) return { error: 'Elegí dónde pautaste.' };
  const gasto = {
    id: newId('G'),
    fecha,
    categoria,
    ...(categoria === 'publicidad' && isPlataforma(plataforma) ? { plataforma } : {}),
    monto,
    detalle: txt(f, 'detalle', 200),
    createdAt: new Date().toISOString(),
  };
  await gastosStore.set(gasto.id, gasto);
  refrescar();
  return { ok: true, message: 'Gasto cargado.' };
}

export async function borrarGasto(f: FormData) {
  if (!(await isAdmin())) return;
  await gastosStore.remove(txt(f, 'id'));
  refrescar();
}

// ── Compras a proveedores ────────────────────────────────────────────────────────

async function recibir(compra: Compra) {
  for (const l of compra.lineas) {
    if (!getBook(l.id)) continue;
    await adjustStock(l.id, l.qty);
    if (l.unitCost > 0) await setCosto(l.id, l.unitCost);
  }
  revalidatePath('/', 'layout');
}

export async function crearCompra(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  await loadCatalog();
  const fecha = txt(f, 'fecha');
  const flete = pesos(f, 'flete');
  if (!YMD_RE.test(fecha)) return { error: 'Elegí la fecha.' };
  if (Number.isNaN(flete) || flete < 0) return { error: 'Revisá el flete.' };
  const lineas = parseLineas(f);
  if (typeof lineas === 'string') return { error: lineas };
  if (lineas.some((l) => l.price <= 0)) return { error: 'Poné el costo de cada libro.' };
  const recibido = f.get('recibido') === 'on';
  const compra: Compra = {
    id: newId('C'),
    fecha,
    proveedor: txt(f, 'proveedor', 120) || 'Sin nombre',
    lineas: lineas.map((l): LineaCompra => ({ id: l.id, title: fullTitle(getBook(l.id)!), qty: l.qty, unitCost: l.price })),
    flete,
    estado: recibido ? 'recibido' : 'pedido',
    ...(recibido ? { recibidoEl: fecha } : {}),
    notas: txt(f, 'notas', 500) || undefined,
    createdAt: new Date().toISOString(),
  };
  await comprasStore.set(compra.id, compra);
  if (recibido) await recibir(compra);
  refrescar();
  return {
    ok: true,
    message: recibido ? 'Compra cargada: sumamos las unidades al stock y actualizamos los costos.' : 'Pedido al proveedor cargado. Marcalo como recibido cuando lleguen los libros.',
  };
}

export async function marcarRecibida(f: FormData) {
  if (!(await isAdmin())) return;
  await loadCatalog();
  const compra = await comprasStore.get(txt(f, 'id'));
  if (!compra || compra.estado === 'recibido') return;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  const updated: Compra = { ...compra, estado: 'recibido', recibidoEl: today };
  await comprasStore.set(compra.id, updated);
  await recibir(updated);
  refrescar();
}

export async function borrarCompra(f: FormData) {
  if (!(await isAdmin())) return;
  const compra = await comprasStore.get(txt(f, 'id'));
  if (!compra) return;
  await loadCatalog();
  // Si ya había sumado stock, lo saca (lo que quede: nunca baja de 0).
  if (compra.estado === 'recibido') {
    for (const l of compra.lineas) if (getBook(l.id)) await adjustStock(l.id, -l.qty);
    revalidatePath('/', 'layout');
  }
  await comprasStore.remove(compra.id);
  refrescar();
}

// ── Costos y ajustes ─────────────────────────────────────────────────────────────

export async function guardarCosto(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  await loadCatalog();
  const id = txt(f, 'id');
  if (!getBook(id)) return { error: 'Ese libro ya no existe.' };
  const costo = pesos(f, 'costo');
  if (Number.isNaN(costo) || costo < 0 || costo > 5_000_000) return { error: 'Revisá el costo.' };
  await setCosto(id, costo);
  refrescar();
  return { ok: true, message: costo ? 'Guardado.' : 'Vuelve al costo estimado.' };
}

export async function guardarAjustes(_p: FinState, f: FormData): Promise<FinState> {
  if (!(await isAdmin())) return SESION;
  const comision = Number(String(f.get('comisionMP') ?? '').replace(',', '.').replace('%', '').trim() || 0);
  const packaging = pesos(f, 'packaging');
  if (!Number.isFinite(comision) || comision < 0 || comision > 30) return { error: 'La comisión va en %, entre 0 y 30.' };
  if (Number.isNaN(packaging) || packaging < 0 || packaging > 100_000) return { error: 'Revisá el packaging por pedido.' };
  const meta = pesos(f, 'metaMensual');
  const fijos = pesos(f, 'gastosFijos');
  if (Number.isNaN(meta) || meta < 0 || meta > 1_000_000_000) return { error: 'Revisá la meta del mes.' };
  if (Number.isNaN(fijos) || fijos < 0 || fijos > 100_000_000) return { error: 'Revisá los gastos fijos.' };
  await saveAjustes({ comisionMP: comision, packagingPorPedido: packaging, metaMensual: meta, gastosFijos: fijos });
  refrescar();
  return { ok: true, message: 'Ajustes guardados.' };
}
