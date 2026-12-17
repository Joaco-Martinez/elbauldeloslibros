import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AdminNav } from '@/components/admin/AdminNav';
import { PageHero } from '@/components/checkout/PageHero';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { isAdmin } from '@/lib/adminAuth';

type Tab = 'numeros' | 'ventas' | 'gastos' | 'compras';

/** Marco de las páginas de números, ventas, gastos y compras (solo con sesión). */
export async function FinShell({ title, current, children }: { title: string; current: Tab; children: ReactNode }) {
  if (!(await isAdmin())) redirect(`/admin/pedidos`);
  return (
    <>
      <PageHero id={`${current}-title`} title={title} />
      <section aria-labelledby={`${current}-title`} className="section-pad bg-cream">
        <div className="container-site">
          <AdminNav current={current} />
          {children}
        </div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />
    </>
  );
}
