import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { orderStore } from '@/lib/orderStore';
import { getOrigin } from '@/lib/origin';
import { RECEIPT_MAX_BYTES, RECEIPT_TYPES, receiptBlocker, recordReceipt } from '@/lib/recordReceipt';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * El cliente sube el comprobante de transferencia desde la web (confirmación del pedido o seguimiento).
 * Se valida con la clave secreta del pedido (la misma del link de seguimiento).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'No pudimos leer el archivo.' }, { status: 400 });
  }
  const token = String(form.get('token') ?? '');
  const file = form.get('file');

  const order = await orderStore.get(id);
  if (!order || !token || !safeEqual(token, order.token)) {
    return NextResponse.json({ error: 'No encontramos el pedido.' }, { status: 404 });
  }
  const blocker = receiptBlocker(order);
  if (blocker) {
    const extra = order.status === 'cancelado' ? ' Escribinos por WhatsApp y lo vemos.' : '';
    return NextResponse.json({ error: blocker + extra }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Elegí el archivo del comprobante.' }, { status: 400 });
  if (!RECEIPT_TYPES.includes(file.type)) return NextResponse.json({ error: 'Tiene que ser una foto o un PDF.' }, { status: 400 });
  if (file.size > RECEIPT_MAX_BYTES) return NextResponse.json({ error: 'El archivo pesa más de 4 MB. Probá con una captura.' }, { status: 400 });

  const receipt = {
    mime: file.type,
    name: (file.name || 'comprobante').slice(0, 80),
    data: Buffer.from(await file.arrayBuffer()).toString('base64'),
    uploadedAt: new Date().toISOString(),
  };
  try {
    await recordReceipt(order, receipt, await getOrigin(), 'web');
  } catch (err) {
    console.error('[comprobante] No se pudo guardar', order.id, err);
    return NextResponse.json({ error: 'No pudimos guardarlo. Probá de nuevo o mandalo por WhatsApp.' }, { status: 500 });
  }
  revalidatePath('/admin/pedidos');
  return NextResponse.json({ ok: true });
}
