import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/adminAuth';
import { isSubscription, pushAdmin, removeSubscription, saveSubscription } from '@/lib/push';

/**
 * Suscripción a los avisos push del panel (botón "Activar avisos" en /admin).
 * POST { subscription } suscribe este dispositivo · POST { subscription, test: true } además manda un aviso de prueba ·
 * DELETE { endpoint } lo da de baja. Solo con la sesión del panel iniciada.
 */
export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Iniciá sesión en el panel.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { subscription?: unknown; test?: unknown } | null;
  if (!isSubscription(body?.subscription)) return NextResponse.json({ error: 'Suscripción inválida.' }, { status: 400 });
  await saveSubscription(body.subscription);
  if (body.test === true) {
    await pushAdmin({
      title: '🔔 Avisos activados',
      body: 'Te vamos a avisar acá de los pedidos nuevos, comprobantes, pagos y chats de Instagram.',
      url: '/admin/pedidos',
      tag: 'prueba',
    });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Iniciá sesión en el panel.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== 'string') return NextResponse.json({ error: 'Falta el endpoint.' }, { status: 400 });
  await removeSubscription(body.endpoint);
  return NextResponse.json({ ok: true });
}
