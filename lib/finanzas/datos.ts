import type { Canal } from '@/lib/canales';
import { hashStore } from '@/lib/finanzas/store';

/** Fechas del panel: siempre día de Argentina, "YYYY-MM-DD". */
const TZ = 'America/Argentina/Buenos_Aires';
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const diaDe = (d: Date | string | number) => dayFmt.format(new Date(d));
export const hoy = () => diaDe(Date.now());
export const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

// ── Ventas cargadas a mano (Instagram, WhatsApp, ferias…) ─────────────────────────

export const PAGOS = {
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  mercadopago: 'Mercado Pago',
  otro: 'Otro',
} as const;
export type Pago = keyof typeof PAGOS;
export const isPago = (v: unknown): v is Pago => typeof v === 'string' && v in PAGOS;

export interface LineaVenta {
  id: string;
  title: string;
  qty: number;
  /** Precio cobrado por unidad. */
  unitPrice: number;
  /** Costo por unidad al momento de la venta. */
  unitCost: number;
}

export interface VentaManual {
  id: string;
  fecha: string;
  canal: Canal;
  pago: Pago;
  cliente?: string;
  lineas: LineaVenta[];
  /** Lo que el cliente pagó de envío. */
  envioCobrado: number;
  notas?: string;
  /** Si al cargarla se restaron las unidades del stock (se devuelven al borrarla). */
  descontoStock: boolean;
  createdAt: string;
  /** Clave del link privado para que el cliente deje su opinión (se crea al copiar el link). */
  opinionToken?: string;
  /** Cuándo dejó su opinión (el link deja de funcionar). */
  reviewedAt?: string;
  /** Regalos acreditados a mano en el baúl de este mail (ver lib/regalosVenta.ts). */
  regalo?: { email: string; monto: number; at: string };
  /** Saga completa: la despacha el proveedor, no está en el catálogo ni toca el stock. `canal` es por dónde se vendió. */
  saga?: boolean;
}

/** Sagas que se cargan en el libro de ventas. `cobrado` y `costo` son los valores que ya vienen puestos en el formulario. */
export const SAGAS_VENTA = {
  juegos: { lineaId: 'saga', nombre: 'Los juegos del hambre', titulo: 'Saga Los juegos del hambre (despacha el proveedor)', libros: 5, cobrado: '78.000', costo: '55.000' },
  potter: { lineaId: 'saga-potter', nombre: 'Harry Potter', titulo: 'Saga Harry Potter (despacha el proveedor)', libros: 7, cobrado: '135.000', costo: '102.500' },
  potterAzul: { lineaId: 'saga-potter-azul', nombre: 'Harry Potter en caja azul', titulo: 'Saga Harry Potter en caja azul (despacha el proveedor)', libros: 7, cobrado: '145.000', costo: '102.500' },
  villanos: { lineaId: 'saga-villanos', nombre: 'Villanos de Disney', titulo: 'Saga Villanos de Disney (despacha el proveedor)', libros: 12, cobrado: '130.000', costo: '95.000' },
} as const;
export type SagaVenta = keyof typeof SAGAS_VENTA;
export const isSagaVenta = (v: string): v is SagaVenta => Object.hasOwn(SAGAS_VENTA, v);

export const ventasStore = hashStore<VentaManual>('ventas');

// ── Gastos ───────────────────────────────────────────────────────────────────────

export const CATEGORIAS_GASTO = {
  publicidad: 'Publicidad',
  fletes: 'Envíos y fletes',
  packaging: 'Packaging',
  comisiones: 'Comisiones y bancos',
  servicios: 'Servicios (web, apps)',
  otros: 'Otros',
} as const;
export type CategoriaGasto = keyof typeof CATEGORIAS_GASTO;
export const isCategoriaGasto = (v: unknown): v is CategoriaGasto => typeof v === 'string' && v in CATEGORIAS_GASTO;

/** Dónde se pautó (para el ROAS por canal). */
export const PLATAFORMAS = {
  meta: 'Meta (Instagram / Facebook)',
  google: 'Google',
  tiktok: 'TikTok',
  influencer: 'Influencer / canje',
  otra: 'Otra',
} as const;
export type Plataforma = keyof typeof PLATAFORMAS;
export const isPlataforma = (v: unknown): v is Plataforma => typeof v === 'string' && v in PLATAFORMAS;

/** Qué canales de venta "trae" cada plataforma de anuncios. */
export const CANALES_DE_PLATAFORMA: Record<Plataforma, Canal[]> = {
  meta: ['instagram', 'facebook'],
  google: ['google'],
  tiktok: ['tiktok'],
  influencer: ['instagram', 'tiktok'],
  otra: [],
};

export interface Gasto {
  id: string;
  fecha: string;
  categoria: CategoriaGasto;
  plataforma?: Plataforma;
  monto: number;
  detalle: string;
  createdAt: string;
}

export const gastosStore = hashStore<Gasto>('gastos');

// ── Compras de libros a proveedores ──────────────────────────────────────────────

export interface LineaCompra {
  id: string;
  title: string;
  qty: number;
  unitCost: number;
}

export interface Compra {
  id: string;
  fecha: string;
  proveedor: string;
  lineas: LineaCompra[];
  /** Flete de la compra (cuenta como gasto de envíos el día de la compra). */
  flete: number;
  estado: 'pedido' | 'recibido';
  recibidoEl?: string;
  notas?: string;
  createdAt: string;
}

export const comprasStore = hashStore<Compra>('compras');

// ── Ajustes ──────────────────────────────────────────────────────────────────────

export interface Ajustes {
  /** % que cobra Mercado Pago por venta (con IVA). */
  comisionMP: number;
  /** Packaging por pedido enviado (caja, cinta, etiqueta), si no lo cargás como gasto. */
  packagingPorPedido: number;
  /** Meta de ganancia neta del mes (0 = sin meta). */
  metaMensual?: number;
  /** Gastos fijos por mes (web, bot, apps…) para el punto de equilibrio (0 = se usa lo cargado en Servicios). */
  gastosFijos?: number;
}

const ajustesStore = hashStore<Ajustes>('ajustes');
export const AJUSTES_DEFAULT: Ajustes = { comisionMP: 0, packagingPorPedido: 0, metaMensual: 0, gastosFijos: 0 };

export async function getAjustes(): Promise<Ajustes & { cargados: boolean }> {
  const a = await ajustesStore.get('general');
  return a ? { ...AJUSTES_DEFAULT, ...a, cargados: true } : { ...AJUSTES_DEFAULT, cargados: false };
}
export const saveAjustes = (a: Ajustes) => ajustesStore.set('general', a);

// ── Historia del stock (una foto por día) ────────────────────────────────────────

/** Unidades por libro ese día (solo libros con stock controlado). */
export type FotoStock = Record<string, number>;
export const stockHistStore = hashStore<FotoStock>('stock');
