import Link from 'next/link';
import { logout } from '@/app/admin/actions';
import { needsPersonList } from '@/lib/instagram/store';
import { vapidPublicKey } from '@/lib/push';
import { chargePeriod, formatDay, getServiceStatus, owedCharges } from '@/lib/servicioWeb';
import { PushToggle } from './PushToggle';

type Tab = 'numeros' | 'ventas' | 'gastos' | 'compras' | 'pedidos' | 'instagram' | 'carritos' | 'libros' | 'secciones' | 'stock' | 'opiniones' | 'arrepentimientos' | 'servicio-web';

/** Menú del panel: Pedidos / Carritos / Libros / Secciones / Stock / … / Cerrar sesión, con el aviso de pago del servicio web. */
export async function AdminNav({ current }: { current: Tab }) {
  const status = await getServiceStatus();
  // Chats de Instagram que esperan a una persona (contador en la pestaña).
  const waiting = await needsPersonList().then((l) => l.length).catch(() => 0);
  const owed = owedCharges(status);
  const tab = (key: Tab, label: string) => (
    <Link
      href={`/admin/${key}`}
      aria-current={current === key ? 'page' : undefined}
      className={`btn h-9 px-4 text-[13px] ${current === key ? 'bg-forest text-cream' : 'border-[1.5px] border-ink text-ink'}`}
    >
      {label}
    </Link>
  );
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Panel" className="flex flex-wrap gap-2">
          {tab('numeros', 'Números')}
          {tab('pedidos', 'Pedidos')}
          {tab('instagram', waiting > 0 ? `Instagram · ${waiting} te necesitan` : 'Instagram')}
          {tab('ventas', 'Libro de ventas')}
          {tab('gastos', 'Gastos')}
          {tab('compras', 'Compras')}
          {tab('carritos', 'Carritos')}
          {tab('libros', 'Libros')}
          {tab('secciones', 'Secciones')}
          {tab('stock', 'Stock')}
          {tab('opiniones', 'Opiniones')}
          {tab('arrepentimientos', 'Arrepentimientos')}
          {status && tab('servicio-web', 'Servicio web')}
        </nav>
        <div className="flex flex-wrap items-center gap-4">
          <PushToggle publicKey={vapidPublicKey()} />
          <form action={logout}>
            <button type="submit" className="text-[13px] font-bold underline underline-offset-2">
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
      {status && owed.length > 0 && current !== 'servicio-web' && (
        <Link
          href="/admin/servicio-web"
          className={`focus-ring mb-6 block rounded-card px-5 py-4 text-[14px] font-bold hover:underline ${
            status.suspended ? 'bg-brick text-cream' : 'bg-mustard text-forest'
          }`}
        >
          {status.suspended
            ? '⚠ La tienda está en mantenimiento por falta de pago del servicio web: los clientes no la pueden ver. Pagar ahora →'
            : `⚠ Pago pendiente del mantenimiento web (${chargePeriod(owed[0])}). Si no se paga, la tienda pasa a mantenimiento el ${formatDay(owed[0].suspendFrom)}. Pagar ahora →`}
        </Link>
      )}
    </>
  );
}
