import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/adminAuth';
import { expireUnpaidOrders } from '@/lib/expireOrders';
import { sendRegalosRecordatorio } from '@/lib/notify';
import { getOrigin } from '@/lib/origin';
import { fotoStockDeHoy } from '@/lib/finanzas/metricas';
import { enviarAvisosRegalos } from '@/lib/regalos';
import { sendDueReviewRequests } from '@/lib/reviewRequests';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * Cancela los pedidos sin pagar con más de 24 h y devuelve el stock.
 * Lo llaman: el panel al abrirse (con tu sesión) y Vercel Cron (vercel.json), que manda solo
 * el encabezado "Authorization: Bearer <CRON_SECRET>" cuando la variable está cargada en Vercel.
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get('authorization') ?? '';
  const byCron = Boolean(secret) && safeEqual(auth, `Bearer ${secret}`);
  if (!byCron && !(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const origin = await getOrigin();
  const expired = await expireUnpaidOrders(origin);
  // De paso: mails "¿Cómo te fue?" a los entregados hace 3 días.
  const reviewRequests = await sendDueReviewRequests(origin).catch((err) => {
    console.error('[opiniones] No se pudieron mandar los pedidos de opinión', err);
    return 0;
  });
  // Navidad: avisos de regalos por vencer (solo en las fechas de AVISOS, una vez por cliente).
  const avisosRegalos = await enviarAvisosRegalos((to, aviso, datos) => sendRegalosRecordatorio(to, aviso, datos, origin)).catch((err) => {
    console.error('[regalos] No se pudieron mandar los avisos', err);
    return 0;
  });
  // Panel de números: una foto del stock por día (para ver cómo evoluciona).
  const fotoStock = await fotoStockDeHoy().catch((err) => {
    console.error('[numeros] No se pudo guardar la foto del stock', err);
    return false;
  });
  return NextResponse.json({ ok: true, expired, reviewRequests, avisosRegalos, fotoStock });
}

export const GET = handle;
export const POST = handle;
