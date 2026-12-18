import Link from 'next/link';
import { logout } from '@/app/admin/actions';
import { needsPersonList } from '@/lib/instagram/store';
import { vapidPublicKey } from '@/lib/push';
import { chargePeriod, formatDay, getServiceStatus, owedCharges } from '@/lib/servicioWeb';
import { PushToggle } from './PushToggle';

type Tab = 'numeros' | 'ventas' | 'gastos' | 'compras' | 'pedidos' | 'instagram' | 'carritos' | 'libros' | 'secciones' | 'stock' | 'opiniones' | 'arrepentimientos' | 'servicio-web';

/** Menú del panel agrupado en Día a día / Plata / Tienda, con Cerrar sesión y el aviso de pago del servicio web. */
export async function AdminNav({ current }: { current: Tab }) {
  const status = await getServiceStatus();
  // Chats de Instagram que esperan a una persona (contador en la pestaña).
  const waiting = await needsPersonList().then((l) => l.length).catch(() => 0);
  const owed = owedCharges(status);
  const tab = (key: Tab, label: string, alert = false) => (
    <Link
      key={key}
      href={`/admin/${key}`}
      aria-current={current === key ? 'page' : undefined}
      className={`focus-ring inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold transition-colors ${
        current === key ? 'bg-forest text-cream' : alert ? 'bg-brick text-cream hover:opacity-90' : 'text-ink hover:bg-beige'
      }`}
    >
      {label}
    </Link>
  );
  const grupos: { titulo: string; tabs: [Tab, string, boolean?][] }[] = [
    {
      titulo: 'Día a día',
      tabs: [
        ['pedidos', 'Pedidos'],
        ['instagram', waiting > 0 ? `Instagram · ${waiting}` : 'Instagram', waiting > 0],
        ['carritos', 'Carritos'],
        ['arrepentimientos', 'Arrepentimientos'],
      ],
    },
    {
      titulo: 'Plata',
      tabs: [
        ['numeros', 'Números'],
        ['ventas', 'Libro de ventas'],
        ['gastos', 'Gastos'],
        ['compras', 'Compras'],
      ],
    },
    {
      titulo: 'Tienda',
      tabs: [
        ['libros', 'Libros'],
        ['stock', 'Stock'],
        ['secciones', 'Secciones'],
        ['opiniones', 'Opiniones'],
        ...(status ? ([['servicio-web', 'Servicio web']] as [Tab, string][]) : []),
      ],
    },
  ];
  return (
    <>
      <div className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-end gap-4">
          <PushToggle publicKey={vapidPublicKey()} />
          <form action={logout}>
            <button type="submit" className="text-[13px] font-bold underline underline-offset-2">
              Cerrar sesión
            </button>
          </form>
        </div>
        <nav aria-label="Panel" className="divide-y divide-beige rounded-card border-[1.5px] border-ink bg-cream">
          {grupos.map((g) => (
            <div key={g.titulo} className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
              <span className="w-24 shrink-0 px-1 text-[11px] font-bold uppercase tracking-[0.08em] text-leather">{g.titulo}</span>
              <div className="-mx-1 flex gap-1 overflow-x-auto px-1 sm:flex-wrap sm:overflow-visible">
                {g.tabs.map(([key, label, alert]) => tab(key, label, alert))}
              </div>
            </div>
          ))}
        </nav>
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
