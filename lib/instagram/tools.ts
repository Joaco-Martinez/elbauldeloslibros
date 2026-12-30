import { diasHabiles } from '@/lib/diasHabiles';
import type Anthropic from '@anthropic-ai/sdk';
import { fullTitle, getBook } from '@/data/books';
import { loadCatalog } from '@/lib/catalog';
import { getCostMap } from '@/lib/finanzas/costos';
import { DELIVERY_LABEL, isCordobaCapital, type Delivery } from '@/lib/delivery';
import { formatPrice } from '@/lib/formatPrice';
import { MAX_QTY_PER_BOOK } from '@/lib/limits';
import { orderStore } from '@/lib/orderStore';
import type { Order } from '@/lib/orderTypes';
import { createOrder, orderShippingCost, parseOrderRequest } from '@/lib/orders';
import { placeOrder } from '@/lib/placeOrder';
import { computeTotals, type LineInput, type PaymentMethod } from '@/lib/pricing';
import { trackingUrl } from '@/lib/receipt';
import { RECEIPT_TYPES, receiptBlocker, recordReceipt } from '@/lib/recordReceipt';
import { SHIPPING_ETA, shippingZone } from '@/lib/shipping';
import { PROVINCIAS, transferRows } from '@/lib/site';
import { getStockMap, isAvailable } from '@/lib/stock';
import { addChatOrder, chatOrders } from './store';

/**
 * Herramientas del agente de Instagram. Todo se calcula en el servidor con las mismas funciones que la web
 * (precios, envío, stock): el agente nunca inventa un total.
 */

/** Archivo que el cliente mandó en los mensajes que se están contestando (para guardarlo como comprobante). */
export interface IncomingFile {
  mime: string;
  data: string;
  name: string;
}

export interface ToolContext {
  chatId: string;
  username: string | null;
  origin: string;
  /** Fotos / PDF de los mensajes nuevos del cliente, en orden. */
  files: IncomingFile[];
  /** Pedidos creados en esta respuesta. */
  created: Order[];
  /** Comprobantes guardados en esta respuesta (ids de pedido). */
  receipts: string[];
}

const ENTREGAS = ['envio', 'sucursal', 'retiro', 'uber'] as const;
const PAGOS = ['transferencia', 'mercadopago'] as const;

const librosSchema = {
  type: 'array',
  description: 'Libros del pedido, con el id de la lista del catálogo.',
  items: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'El id del libro tal cual aparece en la lista (ej. "el-principito").' },
      cantidad: { type: 'integer', description: `Ejemplares (1 a ${MAX_QTY_PER_BOOK}).` },
    },
    required: ['id', 'cantidad'],
    additionalProperties: false,
  },
} as const;

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'calcular_pedido',
    description:
      'Calcula el pedido con los precios y el stock de la web en este momento: precio de cada libro, si hay stock, ' +
      'opciones de entrega con su costo y demora, y el total con transferencia y con Mercado Pago. ' +
      'Usala SIEMPRE antes de decir un costo de envío o un total, y para armar el resumen antes de crear el pedido. ' +
      'Si todavía no sabés la provincia, pasá provincia "" y te devuelve solo los libros.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        libros: librosSchema,
        provincia: { type: 'string', enum: ['', ...PROVINCIAS], description: 'Provincia del cliente, o "" si no la sabés.' },
        ciudad: { type: 'string', description: 'Localidad (o "" si no la sabés). Hace falta para saber si es Córdoba Capital.' },
        cp: { type: 'string', description: 'Código postal (o "").' },
      },
      required: ['libros', 'provincia', 'ciudad', 'cp'],
      additionalProperties: false,
    },
  },
  {
    name: 'crear_pedido',
    description:
      'Crea el pedido en la web (descuenta el stock y queda cargado en el panel). Usala SOLO cuando el cliente ya confirmó ' +
      'el resumen (libros, entrega, forma de pago y total) con un "sí" o equivalente, y tenés todos los datos. ' +
      'Devuelve el código del pedido, el link de seguimiento y, según el pago, el link de Mercado Pago o los datos para transferir. ' +
      'Si devuelve un error, explicale al cliente qué falta o qué corregir, con tus palabras.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        libros: librosSchema,
        entrega: {
          type: 'string',
          enum: [...ENTREGAS],
          description:
            'envio = Correo Argentino a domicilio · sucursal = Correo Argentino a sucursal · retiro = retira en persona (solo Córdoba Capital) · uber = Uber Moto (solo Córdoba Capital).',
        },
        pago: { type: 'string', enum: [...PAGOS] },
        nombre: { type: 'string', description: 'Nombre y apellido.' },
        email: { type: 'string', description: 'Email (ahí le llega el pedido y cada novedad).' },
        telefono_area: { type: 'string', description: 'Código de área del celular, sin 0 (ej. "351", "11").' },
        telefono_numero: { type: 'string', description: 'Número del celular sin el 15 (ej. "5550000").' },
        calle: { type: 'string', description: 'Calle y número. "" si es retiro o envío a sucursal.' },
        piso_depto: { type: 'string', description: 'Piso / depto, o "".' },
        ciudad: { type: 'string', description: 'Localidad.' },
        provincia: { type: 'string', enum: [...PROVINCIAS] },
        cp: { type: 'string', description: 'Código postal.' },
        notas: {
          type: 'string',
          description: 'Aclaraciones para el envío (ej. sucursal de Correo preferida, horarios), o "".',
        },
      },
      required: [
        'libros',
        'entrega',
        'pago',
        'nombre',
        'email',
        'telefono_area',
        'telefono_numero',
        'calle',
        'piso_depto',
        'ciudad',
        'provincia',
        'cp',
        'notas',
      ],
      additionalProperties: false,
    },
  },
  {
    name: 'guardar_comprobante',
    description:
      'Guarda como comprobante de transferencia la foto o el PDF que el cliente mandó en sus últimos mensajes, en un pedido de este chat. ' +
      'Usala solo si lo que mandó es un comprobante de pago (transferencia, captura del home banking o de la billetera). ' +
      'Si es otra cosa (la foto de un libro, por ejemplo), no la uses. Esto NO confirma el pago: el equipo lo revisa.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        codigo_pedido: { type: 'string', description: 'Código del pedido (de los pedidos de este chat).' },
        archivo: { type: 'integer', description: 'Cuál de los archivos nuevos, empezando en 1 (normalmente el último).' },
      },
      required: ['codigo_pedido', 'archivo'],
      additionalProperties: false,
    },
  },
];

type Json = Record<string, unknown>;

function cleanItems(raw: unknown): { ok: true; items: LineInput[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: 'No hay libros en el pedido.' };
  const merged = new Map<string, number>();
  for (const it of raw as { id?: unknown; cantidad?: unknown }[]) {
    const id = typeof it?.id === 'string' ? it.id.trim() : '';
    const qty = Number(it?.cantidad);
    if (!id || !getBook(id)) return { ok: false, error: `No existe un libro con id "${id}". Usá el id exacto de la lista.` };
    if (!Number.isInteger(qty) || qty < 1) return { ok: false, error: `Cantidad inválida para "${id}".` };
    merged.set(id, (merged.get(id) ?? 0) + qty);
  }
  const items = [...merged].map(([id, qty]) => ({ id, qty }));
  const tooMany = items.find((i) => i.qty > MAX_QTY_PER_BOOK);
  if (tooMany) return { ok: false, error: `Máximo ${MAX_QTY_PER_BOOK} ejemplares por libro.` };
  return { ok: true, items };
}

async function calcularPedido(input: Json): Promise<Json> {
  await loadCatalog();
  const parsed = cleanItems(input.libros);
  if (!parsed.ok) return { error: parsed.error };
  const { items } = parsed;
  const stock = await getStockMap();

  const libros = items.map(({ id, qty }) => {
    const b = getBook(id)!;
    const units = stock[id];
    const hay = isAvailable(units) && (units === null || units === undefined || units >= qty);
    return {
      id,
      titulo: fullTitle(b),
      cantidad: qty,
      precio_mercadopago: formatPrice(b.price),
      precio_transferencia: formatPrice(b.precioTransferencia),
      hay_stock: hay,
      ...(typeof units === 'number' && !hay ? { quedan: Math.max(units, 0) } : {}),
    };
  });

  const provincia = typeof input.provincia === 'string' ? input.provincia : '';
  const ciudad = typeof input.ciudad === 'string' ? input.ciudad : '';
  const cp = typeof input.cp === 'string' ? input.cp : '';
  const totales = (delivery: Delivery) => {
    const envio = provincia ? orderShippingCost(items, provincia, delivery) : 0;
    return Object.fromEntries(
      (['transferencia', 'mercadopago'] as PaymentMethod[]).map((m) => {
        const t = computeTotals(items, m, envio);
        return [
          m,
          {
            total: formatPrice(t.total),
            ...(t.discount ? { descuento_transferencia: formatPrice(t.discount) } : {}),
            ...(t.regalo ? { suma_en_regalos: formatPrice(t.regalo) } : {}),
          },
        ];
      }),
    );
  };

  if (!provincia) {
    return { libros, solo_libros: totales('retiro'), nota: 'Falta la provincia para calcular el envío.' };
  }

  const capital = isCordobaCapital(provincia, ciudad, cp);
  const zone = shippingZone(provincia);
  const opciones = capital
    ? [
        { entrega: 'retiro', nombre: DELIVERY_LABEL.retiro, costo: 'sin costo', detalle: 'Se coordina por WhatsApp dónde y cuándo.', totales: totales('retiro') },
        { entrega: 'uber', nombre: DELIVERY_LABEL.uber, costo: 'el viaje lo paga el cliente al recibir', detalle: 'Se coordina por WhatsApp.', totales: totales('uber') },
      ]
    : (['sucursal', 'envio'] as const).map((d) => ({
        entrega: d,
        nombre: DELIVERY_LABEL[d],
        costo: formatPrice(orderShippingCost(items, provincia, d)),
        demora: zone ? `${SHIPPING_ETA[zone]} desde que se despacha` : undefined,
        totales: totales(d),
      }));

  return {
    libros,
    ...(libros.some((l) => !l.hay_stock) ? { atencion: 'Hay libros sin stock suficiente: no se puede crear el pedido con esos.' } : {}),
    cordoba_capital: capital,
    opciones_de_entrega: opciones,
  };
}

const sameLines = (o: Order, items: LineInput[]) =>
  o.lines.length === items.length && items.every((i) => o.lines.some((l) => l.id === i.id && l.qty === i.qty));

function orderResult(order: Order, origin: string, yaExistia = false): Json {
  const seguimiento = trackingUrl(origin, order.id, order.token);
  return {
    ok: true,
    ...(yaExistia ? { aviso: 'Este pedido ya se había creado hace un rato en este chat: no se creó otro.' } : {}),
    codigo: order.codigo,
    total: formatPrice(order.total),
    ...(order.shippingCost ? { envio: formatPrice(order.shippingCost) } : {}),
    entrega: DELIVERY_LABEL[order.delivery ?? 'envio'],
    pago: order.method,
    link_seguimiento: seguimiento,
    seguimiento_con_codigo: `${origin}/seguimiento (escribiendo el código ${order.codigo})`,
    ...(order.method === 'mercadopago'
      ? { link_pago_mercadopago: order.mpInitPoint }
      : {
          datos_para_transferir: Object.fromEntries(transferRows()),
          comprobante: 'Que lo mande por acá (foto o PDF) o lo suba en el link de seguimiento.',
        }),
    reserva: 'El stock queda reservado 24 h. Si no se paga en ese plazo, el pedido se cancela solo.',
    ...((order.regalo ?? 0) > 0 ? { regalos: `Suma ${formatPrice(order.regalo ?? 0)} en regalos cuando se confirme el pago.` } : {}),
  };
}

async function crearPedido(input: Json, ctx: ToolContext): Promise<Json> {
  await loadCatalog();
  const parsed = cleanItems(input.libros);
  if (!parsed.ok) return { error: parsed.error };
  const { items } = parsed;

  // Por si el agente intenta crear dos veces el mismo pedido (o el cliente confirma dos veces).
  for (const id of (await chatOrders(ctx.chatId)).slice(-3)) {
    const prev = await orderStore.get(id);
    if (prev && prev.status === 'recibido' && Date.now() - Date.parse(prev.createdAt) < 30 * 60_000 && sameLines(prev, items)) {
      return orderResult(prev, ctx.origin, true);
    }
  }

  const str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string).trim() : '');
  const area = str('telefono_area').replace(/\D/g, '').replace(/^0+/, '').replace(/^54/, '');
  let numero = str('telefono_numero').replace(/\D/g, '');
  if (numero.startsWith('15') && area.length + numero.length === 12) numero = numero.slice(2);
  const body = {
    items: items.map((i) => ({ id: i.id, qty: i.qty })),
    method: str('pago'),
    delivery: str('entrega'),
    customer: {
      nombre: str('nombre'),
      email: str('email'),
      telefono: `${area} ${numero}`,
      calle: str('calle'),
      pisoDepto: str('piso_depto'),
      ciudad: str('ciudad'),
      provincia: str('provincia'),
      cp: str('cp'),
      notas: str('notas'),
    },
  };
  const valid = parseOrderRequest(body);
  if (!valid.ok) return { error: valid.error };
  const { customer, method, delivery } = valid.data;

  const order = createOrder(valid.data.items, customer, method, delivery, null);
  if (order.lines.length === 0) return { error: 'El pedido quedó vacío.' };
  // Para el panel de números: canal Instagram (mensaje directo).
  order.canal = 'instagram';
  order.origen = { source: 'instagram', medium: 'dm' };
  // Costo de cada libro hoy (para la ganancia en el panel de números), igual que en la web.
  try {
    const costos = await getCostMap();
    order.lines = order.lines.map((l) => (costos[l.id] ? { ...l, unitCost: costos[l.id] } : l));
  } catch (err) {
    console.error('[instagram] No se pudieron leer los costos', err);
  }
  order.instagram = { chatId: ctx.chatId, ...(ctx.username ? { usuario: ctx.username } : {}) };

  const placed = await placeOrder(order, ctx.origin);
  if (!placed.ok) return { error: placed.error };
  await addChatOrder(ctx.chatId, placed.order.id);
  ctx.created.push(placed.order);
  return orderResult(placed.order, ctx.origin);
}

async function guardarComprobante(input: Json, ctx: ToolContext): Promise<Json> {
  const codigo = typeof input.codigo_pedido === 'string' ? input.codigo_pedido.trim().toUpperCase() : '';
  const ids = await chatOrders(ctx.chatId);
  const orders = (await Promise.all(ids.map((id) => orderStore.get(id)))).filter((o): o is Order => o !== null);
  const order = orders.find((o) => o.codigo === codigo || o.id === codigo);
  if (!order) return { error: `No hay un pedido con código "${codigo}" en este chat.` };
  const blocker = receiptBlocker(order);
  if (blocker) return { error: blocker };

  const n = Number(input.archivo);
  const file = ctx.files[(Number.isInteger(n) && n >= 1 ? n : ctx.files.length) - 1];
  if (!file) return { error: 'No hay ninguna foto o PDF nuevo en los últimos mensajes del cliente.' };
  if (!RECEIPT_TYPES.includes(file.mime)) return { error: 'Ese archivo no es una foto o un PDF.' };

  await recordReceipt(
    order,
    { mime: file.mime, name: file.name, data: file.data, uploadedAt: new Date().toISOString() },
    ctx.origin,
    'instagram',
  );
  ctx.receipts.push(order.id);
  return { ok: true, codigo: order.codigo, nota: 'Guardado. El equipo revisa que haya entrado la plata y confirma el pago (le llega un mail).' };
}

export async function runTool(name: string, input: unknown, ctx: ToolContext): Promise<Json> {
  const args = (input && typeof input === 'object' ? input : {}) as Json;
  switch (name) {
    case 'calcular_pedido':
      return calcularPedido(args);
    case 'crear_pedido':
      return crearPedido(args, ctx);
    case 'guardar_comprobante':
      return guardarComprobante(args, ctx);
    default:
      return { error: `Herramienta desconocida: ${name}` };
  }
}

/** Estado de los pedidos de este chat, para que el agente sepa qué pasó (se manda en cada respuesta). */
export async function chatOrdersSummary(chatId: string, origin: string): Promise<string | null> {
  const ids = await chatOrders(chatId);
  if (ids.length === 0) return null;
  const orders = (await Promise.all(ids.map((id) => orderStore.get(id)))).filter((o): o is Order => o !== null);
  if (orders.length === 0) return null;
  const lines = orders.map((o) => {
    const estado =
      o.status === 'recibido'
        ? o.method === 'transferencia'
          ? o.receiptAt
            ? 'esperando que el equipo confirme el pago (ya mandó el comprobante)'
            : 'esperando la transferencia y el comprobante'
          : 'esperando el pago con Mercado Pago'
        : { pago_confirmado: 'pago confirmado', preparando: 'preparando el paquete', enviado: 'enviado', entregado: 'entregado', cancelado: 'cancelado' }[o.status];
    const pagado = o.history.find((e) => e.status === 'pago_confirmado')?.at;
    const pago = pagado ? ` · pago confirmado el ${new Date(pagado).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Cordoba' })} (pasaron ${diasHabiles(new Date(pagado).getTime(), Date.now())} días hábiles)` : '';
    const tracking = o.shipping.tracking ? ` · seguimiento del correo: ${o.shipping.carrier ?? ''} ${o.shipping.tracking}` : '';
    return `- Código ${o.codigo ?? o.id} (${new Date(o.createdAt).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Cordoba' })}): ${o.lines
      .map((l) => `${l.qty}× ${l.title}`)
      .join(', ')} · ${DELIVERY_LABEL[o.delivery ?? 'envio']} · ${o.method} · total ${formatPrice(o.total)} · ${estado}${pago}${tracking} · link: ${trackingUrl(origin, o.id, o.token)}${
      o.method === 'mercadopago' && o.status === 'recibido' && o.mpInitPoint ? ` · link de pago: ${o.mpInitPoint}` : ''
    }`;
  });
  return `Pedidos que ya se armaron en este chat (datos reales, de ahora):\n${lines.join('\n')}`;
}
