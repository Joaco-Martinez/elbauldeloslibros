import type { Metadata } from 'next';

// El panel nunca tiene que aparecer en Google (además está bloqueado en robots.txt).
// Su propio manifiesto: instalado en el celular abre directo en Pedidos y recibe los avisos push.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'Panel Baúl', statusBarStyle: 'default' },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
