import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminNav } from '@/components/admin/AdminNav';
import { ChatPauseForm } from '@/components/admin/ChatPauseForm';
import { LoginForm } from '@/components/admin/LoginForm';
import { PageHero } from '@/components/checkout/PageHero';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { adminEnabled, isAdmin } from '@/lib/adminAuth';
import { formatPrice } from '@/lib/formatPrice';
import { instagramConfigured, loginMode } from '@/lib/instagram/graph';
import { chatOrders, getAccount, getCachedUsername, getChat, isAgentOff, needsPersonList, pauseReason, recentChats, unpaidAliasChats } from '@/lib/instagram/store';
import { formatDateTime, stepLabel } from '@/lib/orderStatus';
import { orderStore } from '@/lib/orderStore';
import type { Order } from '@/lib/orderTypes';
import { connectAccount, resolveChat, setAgentSwitch } from './actions';

export const metadata: Metadata = { title: 'Instagram', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const SHOWN = 30;

/** Al reactivar un chat, el agente puede contestar el mensaje pendiente (tarda unos segundos). */
export const maxDuration = 300;

export default async function AdminInstagramPage({ searchParams }: { searchParams: Promise<{ conexion?: string; alias?: string }> }) {
  if (!adminEnabled() || !(await isAdmin())) {
    return (
      <Shell>
        <LoginForm next="/admin/instagram" />
      </Shell>
    );
  }

  const off = await isAgentOff();
  const account = await getAccount();
  const { conexion, alias } = await searchParams;
  // Se busca solo cuando lo piden: recorre todas las charlas guardadas.
  const sinPagar = alias
    ? await Promise.all((await unpaidAliasChats()).map(async (c) => ({ ...c, user: await getCachedUsername(c.id) })))
    : null;
  const conexionOk = conexion?.startsWith('ok:');
  const conexionText = conexion?.replace(/^(ok|error):/, '');
  const forcedOff = process.env.IG_AGENTE_APAGADO === '1';
  const missing = [
    !instagramConfigured() && 'IG_ACCESS_TOKEN / IG_APP_SECRET',
    !process.env.ANTHROPIC_API_KEY?.trim() && 'ANTHROPIC_API_KEY',
  ].filter(Boolean);

  const needs = await Promise.all(
    (await needsPersonList()).map(async (n) => {
      const [turns, user, paused] = await Promise.all([getChat(n.id), getCachedUsername(n.id), pauseReason(n.id)]);
      return { ...n, user, paused, last: turns.slice(-3) };
    }),
  );

  const chats = await Promise.all(
    (await recentChats(SHOWN)).map(async ({ id, at }) => {
      const [turns, user, paused, orderIds] = await Promise.all([getChat(id), getCachedUsername(id), pauseReason(id), chatOrders(id)]);
      const orders = (await Promise.all(orderIds.map((o) => orderStore.get(o)))).filter((o): o is Order => o !== null);
      return { id, at, user, paused, orders, last: turns.slice(-2), turns };
    }),
  );

  return (
    <Shell>
      <AdminNav current="instagram" />

      <section id="te-necesitan" aria-labelledby="te-necesitan-title" className="mb-10 scroll-mt-6">
        <h2 id="te-necesitan-title" className="display t-category text-rust">
          Te necesitan <span className="text-ink">({needs.length})</span>
        </h2>
        <p className="mt-2 text-[13px] font-medium">
          Clientes que pidieron hablar con una persona (o que el agente no pudo resolver). El agente no les contesta mientras
          estén en pausa. Escribiles desde Instagram (podés mover el chat a Principal) y, cuando termines, tocá &quot;Ya lo atendí&quot;.
        </p>
        {needs.length === 0 ? (
          <p className="mt-4 rounded-card bg-beige px-5 py-4 text-[14px] font-medium">Nadie esperando. 🙌</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {needs.map((n) => (
              <li key={n.id} className="space-y-3 rounded-card border-l-[6px] border-brick bg-beige px-4 py-4 md:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[15px] font-bold">
                    {n.user ?? `Cliente ${n.id.slice(-6)}`}
                    {n.user?.startsWith('@') && (
                      <a
                        href={`https://www.instagram.com/${n.user.slice(1)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 text-[12px] font-bold underline underline-offset-2"
                      >
                        perfil ↗
                      </a>
                    )}
                  </p>
                  <p className="text-[12px] font-medium">Desde {formatDateTime(new Date(n.at).toISOString())}</p>
                </div>
                {n.resumen && <p className="text-[14px] font-bold">{n.resumen}</p>}
                {n.libros.length > 0 && <p className="text-[13px] font-medium">Libros: {n.libros.join(', ')}</p>}
                {n.last.length > 0 && (
                  <div className="space-y-1 text-[13px]">
                    {n.last.map((t, i) => (
                      <p key={i} className="line-clamp-2">
                        <span className="font-bold">{t.role === 'user' ? 'Cliente' : 'Baúl'}:</span> {t.text}
                      </p>
                    ))}
                  </div>
                )}
                <p className="text-[12px] font-bold">
                  {n.paused ? `Agente en pausa (${n.paused})` : 'La pausa venció: el agente ya está contestando de nuevo en este chat.'}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="https://www.instagram.com/direct/inbox/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn h-10 border-[1.5px] border-ink px-4 text-[13px]"
                  >
                    Abrir Instagram ↗
                  </a>
                  <form action={resolveChat}>
                    <input type="hidden" name="chat" value={n.id} />
                    <button type="submit" className="btn h-10 bg-forest px-4 text-[13px] text-cream">
                      Ya lo atendí · que el agente vuelva a contestar
                    </button>
                  </form>
                  <form action={resolveChat}>
                    <input type="hidden" name="chat" value={n.id} />
                    <input type="hidden" name="reactivar" value="0" />
                    <button type="submit" className="text-[13px] font-bold underline underline-offset-2">
                      Ya lo atendí, pero sigo yo en este chat
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={`flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card px-5 py-4 text-[14px] ${off || missing.length ? 'bg-mustard text-forest' : 'bg-forest text-cream'}`}>
        <p className="font-bold">
          {missing.length
            ? `El agente no puede contestar: faltan ${missing.join(' y ')} en las variables del sitio.`
            : off
              ? 'El agente está apagado: los mensajes se guardan pero no contesta.'
              : 'El agente está contestando los mensajes de Instagram.'}
        </p>
        {!forcedOff && !missing.length && (
          <form action={setAgentSwitch}>
            <input type="hidden" name="apagar" value={off ? '0' : '1'} />
            <button type="submit" className={`btn h-10 px-4 text-[13px] ${off ? 'bg-forest text-cream' : 'border-[1.5px] border-current'}`}>
              {off ? 'Prenderlo' : 'Apagarlo en todos los chats'}
            </button>
          </form>
        )}
        {forcedOff && <p className="text-[13px] font-medium">Está apagado con IG_AGENTE_APAGADO=1 en las variables del sitio.</p>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card bg-beige px-5 py-4 text-[14px]">
        <p className="font-bold">
          {account?.id || account?.webhookId
            ? `Cuenta conectada: ${account.username ? '@' + account.username : (account.id ?? account.webhookId)}${account.subscribedAt ? ` · suscripta el ${formatDateTime(account.subscribedAt)}` : ' · todavía no se tocó "Conectar la cuenta"'}`
            : 'Todavía no hay una cuenta de Instagram conectada.'}{' '}
          <span className="font-medium">(sistema de Meta: {loginMode() === 'unified' ? 'Unified login' : 'Instagram login'})</span>
        </p>
        {!missing.length && (
          <form action={connectAccount}>
            <button type="submit" className="btn h-10 bg-forest px-4 text-[13px] text-cream">
              {account?.subscribedAt ? 'Volver a conectar' : 'Conectar la cuenta'}
            </button>
          </form>
        )}
        {account && (
          <p className="w-full text-[12px] font-medium">
            Ids (para soporte): cuenta {account.id ?? '—'} · avisos {account.webhookId ?? '—'} · envío {account.sendId ?? 'todavía no se mandó ninguno'}
          </p>
        )}
        {conexionText && (
          <p role="status" className={`w-full font-bold ${conexionOk ? 'text-forest' : 'text-brick'}`}>
            {conexionOk ? '✓ ' : '⚠ '}
            {conexionText}
          </p>
        )}
      </div>
      <p className="mt-3 text-[13px] font-medium">
        Si respondés vos desde Instagram, el agente se calla solo en ese chat por {Number(process.env.IG_PAUSA_HORAS) || 12} horas. Los
        pedidos que arma quedan en{' '}
        <Link href="/admin/pedidos" className="font-bold underline underline-offset-2">
          Pedidos
        </Link>{' '}
        con la etiqueta Instagram.
      </p>

      <section id="alias" aria-labelledby="alias-title" className="mt-10 scroll-mt-6">
        <h2 id="alias-title" className="display t-category text-rust">
          Pasaste el alias y no pagaron{sinPagar && <span className="text-ink"> ({sinPagar.length})</span>}
        </h2>
        <p className="mt-2 text-[13px] font-medium">
          Charlas de los últimos 7 días sin comprobante ni pago confirmado después del alias. Revisá cada una antes de escribirle.{' '}
          {!sinPagar && (
            <Link href="/admin/instagram?alias=1#alias" className="font-bold underline underline-offset-2">
              Buscarlos
            </Link>
          )}
        </p>
        {sinPagar && (
          <ul className="mt-4 divide-y-2 divide-beige rounded-card border-2 border-beige">
            {sinPagar.map((c) => (
              <li key={c.id} className="space-y-2 px-4 py-4 text-[13px] md:px-5">
                <p className="text-[15px] font-bold">
                  {c.user?.startsWith('@') ? (
                    <a href={`https://www.instagram.com/${c.user.slice(1)}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      {c.user} ↗
                    </a>
                  ) : (
                    (c.user ?? `Cliente ${c.id.slice(-6)}`)
                  )}
                </p>
                <p className="font-medium">
                  Alias enviado el {formatDateTime(new Date(c.aliasAt).toISOString())} ·{' '}
                  {c.respondio ? 'escribió después, pero no mandó comprobante' : 'no respondió más'}
                </p>
                <details>
                  <summary className="cursor-pointer font-bold underline underline-offset-2">Ver charla ({c.turns.length} mensajes)</summary>
                  <ol className="mt-2 space-y-2 rounded-card bg-beige px-4 py-3">
                    {c.turns.map((t, i) => (
                      <li key={i} className="whitespace-pre-line">
                        <span className="font-bold">{t.role === 'user' ? 'Cliente' : t.manual ? 'Baúl (a mano)' : 'Baúl (agente)'}</span>{' '}
                        <span className="text-[11px] font-medium">{formatDateTime(new Date(t.at).toISOString())}</span>
                        {'\n'}
                        {t.text}
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="display t-category mt-10 text-rust">Chats recientes.</h2>
      {chats.length === 0 ? (
        <p className="mt-4 rounded-card bg-beige px-5 py-4 text-[14px] font-medium">Todavía no llegó ningún mensaje.</p>
      ) : (
        <ul className="mt-4 divide-y-2 divide-beige rounded-card border-2 border-beige">
          {chats.map((c) => (
            <li key={c.id} className="space-y-3 px-4 py-4 md:px-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[15px] font-bold">
                  {c.user ?? `Cliente ${c.id.slice(-6)}`}
                  {c.user?.startsWith('@') && (
                    <a
                      href={`https://www.instagram.com/${c.user.slice(1)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 text-[12px] font-bold underline underline-offset-2"
                    >
                      perfil ↗
                    </a>
                  )}
                </p>
                <p className="text-[12px] font-medium">{formatDateTime(new Date(c.at).toISOString())}</p>
              </div>
              {c.last.length > 0 && (
                <div className="space-y-1 text-[13px]">
                  {c.last.map((t, i) => (
                    <p key={i} className="line-clamp-2">
                      <span className="font-bold">{t.role === 'user' ? 'Cliente' : 'Baúl'}:</span> {t.text}
                    </p>
                  ))}
                </div>
              )}
              {c.turns.length > 2 && (
                <details className="text-[13px]">
                  <summary className="cursor-pointer font-bold underline underline-offset-2">Ver chat completo ({c.turns.length} mensajes)</summary>
                  <ol className="mt-2 space-y-2 rounded-card bg-beige px-4 py-3">
                    {c.turns.map((t, i) => (
                      <li key={i} className="whitespace-pre-line">
                        <span className="font-bold">
                          {t.role === 'user' ? 'Cliente' : t.manual ? 'Baúl (a mano)' : 'Baúl (agente)'}
                        </span>{' '}
                        <span className="text-[11px] font-medium">{formatDateTime(new Date(t.at).toISOString())}</span>
                        {'\n'}
                        {t.text}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {c.orders.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {c.orders.map((o) => (
                    <li key={o.id}>
                      <Link
                        href={`/admin/pedidos/${encodeURIComponent(o.id)}`}
                        className="focus-ring inline-block rounded-full bg-beige px-3 py-1 text-[12px] font-bold hover:underline"
                      >
                        {o.codigo ?? o.id} · {formatPrice(o.total)} · {stepLabel(o.status, o)}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <ChatPauseForm chatId={c.id} paused={c.paused} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-[13px] font-medium">
        Para escribirles:{' '}
        <a href="https://www.instagram.com/direct/inbox/" target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-2">
          bandeja de Instagram ↗
        </a>
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHero id="instagram-admin-title" title="Instagram." />
      <section aria-label="Agente de Instagram" className="section-pad bg-cream">
        <div className="container-site">{children}</div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />
    </>
  );
}
