'use server';

import { revalidatePath } from 'next/cache';
import { isAdmin } from '@/lib/adminAuth';
import { pause, setAgentOff, unpause } from '@/lib/instagram/store';

/** Ids de Instagram (IGSID): solo números. */
const CHAT_RE = /^\d{5,30}$/;

function refresh(orderId?: string) {
  revalidatePath('/admin/instagram');
  if (orderId) revalidatePath(`/admin/pedidos/${encodeURIComponent(orderId)}`);
}

/** Prende o apaga el agente en todos los chats. */
export async function setAgentSwitch(form: FormData) {
  if (!(await isAdmin())) return;
  await setAgentOff(form.get('apagar') === '1');
  refresh();
}

/** Pausa el agente en un chat (vos le respondés a mano). */
export async function pauseChat(form: FormData) {
  if (!(await isAdmin())) return;
  const chat = String(form.get('chat') ?? '');
  if (!CHAT_RE.test(chat)) return;
  const hours = Math.min(Math.max(Number(form.get('horas')) || 24, 1), 24 * 30);
  await pause(chat, hours, 'pausado desde el panel');
  refresh(String(form.get('pedido') ?? '') || undefined);
}

/** El agente vuelve a contestar en ese chat. */
export async function resumeChat(form: FormData) {
  if (!(await isAdmin())) return;
  const chat = String(form.get('chat') ?? '');
  if (!CHAT_RE.test(chat)) return;
  await unpause(chat);
  refresh(String(form.get('pedido') ?? '') || undefined);
}
