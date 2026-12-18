'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/adminAuth';
import { replyIfPending } from '@/lib/instagram/responder';
import { findAccounts, instagramConfigured, subscribeAccount } from '@/lib/instagram/graph';
import { getAccount, pause, resolveNeedsPerson, setAccount, setAgentOff, setResumedAt, unpause } from '@/lib/instagram/store';

/** Ids de Instagram (IGSID): solo números. */
const CHAT_RE = /^\d{5,30}$/;

async function siteOrigin(): Promise<string> {
  const env = process.env.SITE_URL?.trim().replace(/\/$/, '');
  if (env) return env;
  const h = await headers();
  return `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
}

/** Si el cliente quedó esperando respuesta, el agente le contesta (después de responder al panel). */
async function answerPending(chat: string) {
  const origin = await siteOrigin();
  after(() => replyIfPending(chat, origin));
}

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
  await Promise.all([unpause(chat), setResumedAt(chat), resolveNeedsPerson(chat)]);
  await answerPending(chat);
  refresh(String(form.get('pedido') ?? '') || undefined);
}

/**
 * "Conectar la cuenta": busca la cuenta de Instagram a la que llega el token, la suscribe a los avisos
 * de mensajes y la anota. Se puede tocar las veces que haga falta.
 */
export async function connectAccount() {
  if (!(await isAdmin())) return;
  let result: string;
  if (!instagramConfigured()) {
    result = 'error:Faltan IG_ACCESS_TOKEN e IG_APP_SECRET en Vercel (y un Redeploy).';
  } else {
    try {
      const accounts = await findAccounts();
      const wanted = process.env.IG_ACCOUNT_ID?.trim();
      const account = (wanted && accounts.find((a) => a.id === wanted)) || accounts[0] || (wanted ? { id: wanted } : null);
      if (!account) {
        result = 'error:El token no tiene ninguna cuenta de Instagram asignada. Revisá en Meta que la cuenta del Baúl esté agregada a la configuración.';
      } else {
        await subscribeAccount(account.id);
        await setAccount({ ...((await getAccount()) ?? {}), id: account.id, username: account.username, subscribedAt: new Date().toISOString() });
        result = `ok:Cuenta ${account.username ? '@' + account.username : account.id} conectada y suscripta a los mensajes.`;
      }
    } catch (err) {
      console.error('[instagram] No se pudo conectar la cuenta', err);
      result = `error:${err instanceof Error ? err.message : 'Error desconocido'}`.slice(0, 300);
    }
  }
  revalidatePath('/admin/instagram');
  redirect(`/admin/instagram?conexion=${encodeURIComponent(result)}`);
}

/** "Ya lo atendí": sale de "Te necesitan" y el agente vuelve a contestar en ese chat. */
export async function resolveChat(form: FormData) {
  if (!(await isAdmin())) return;
  const chat = String(form.get('chat') ?? '');
  if (!CHAT_RE.test(chat)) return;
  await resolveNeedsPerson(chat);
  if (form.get('reactivar') !== '0') {
    await Promise.all([unpause(chat), setResumedAt(chat)]);
    await answerPending(chat);
  }
  refresh();
}
