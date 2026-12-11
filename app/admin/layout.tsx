import type { Metadata } from 'next';

// El panel nunca tiene que aparecer en Google (además está bloqueado en robots.txt).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
