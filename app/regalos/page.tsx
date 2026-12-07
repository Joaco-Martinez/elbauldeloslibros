import type { Metadata } from 'next';
import Link from 'next/link';
import { CanjeCards } from '@/components/navidad/CanjeCards';
import { CartelNavidad } from '@/components/navidad/CartelNavidad';
import { Guirnalda } from '@/components/navidad/Guirnalda';
import { SaldoForm } from '@/components/navidad/SaldoForm';
import { Sticker } from '@/components/ui/Sticker';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { formatPrice } from '@/lib/formatPrice';
import { listPrice } from '@/data/books';
import { CANJE_FIN_TEXTO, CANJES, isNavidad, PROMO_FIN_TEXTO } from '@/lib/navidad';
import { pageSeo } from '@/lib/seo';
import { WHATSAPP_DISPLAY } from '@/lib/site';

// Se rearma cada hora: al terminar la promo deja de mostrar el cartel.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Tu baúl de regalos',
  description:
    'Navidad en El Baul de los Libros: pagando con transferencia te regalamos el 10% de cada compra para canjear por envío gratis, descuentos o un libro.',
  ...pageSeo('/regalos'),
};

export default function RegalosPage() {
  const navidad = isNavidad();
  return (
    <>
      <section aria-labelledby="regalos-title" className="relative bg-brick text-cream">
        <Guirnalda id="guirnalda-regalos" />
        <div className="container-site grid items-center gap-10 pb-12 pt-14 md:grid-cols-12 md:pb-14">
          <div className="relative md:col-span-6">
            <h1 id="regalos-title" className="display t-h1-catalog">
              Tu baúl
              <br />
              de regalos.
            </h1>
            <Sticker variant="gift" size={56} rotate={-10} className="right-[8%] top-[-6%] md:right-[12%]" />
            <p className="lede mt-5 !max-w-[42ch]">
              {navidad
                ? `Hasta el ${PROMO_FIN_TEXTO}, pagando con transferencia el 10% de cada compra no se descuenta: te lo regalamos para tu próxima compra.`
                : 'La promo de Navidad ya terminó. Si sumaste regalos, los podés canjear hasta el ' + CANJE_FIN_TEXTO + '.'}
            </p>
          </div>
          <div className="flex justify-center md:col-span-6 md:justify-end">
            <CartelNavidad className="mt-6" />
          </div>
        </div>
      </section>
      <WaveDivider top="brick" band="mustard" bottom="cream" variant={1} />

      <section aria-labelledby="como-funciona" className="section-pad bg-cream text-ink">
        <div className="container-site">
          <h2 id="como-funciona" className="display t-section text-brick">
            Cómo funciona.
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ['Comprá con transferencia', 'Todos los libros tienen un solo precio. Pagando con transferencia, el 10% se suma a tu baúl como regalo.'],
              ['Te llega tu código', 'Cuando confirmamos tu pago te mandamos por mail tu código (BAUL-XXXXXX) y lo que tenés para canjear.'],
              ['Elegí tu regalo', 'En tu próxima compra, escribí el código en el checkout y elegí uno de los regalos de abajo.'],
            ].map(([t, d], i) => (
              <li key={t} className="rounded-card bg-beige/60 p-5 md:p-6">
                <span className="display grid h-10 w-10 place-items-center rounded-full bg-forest text-[22px] text-cream">{i + 1}</span>
                <p className="mt-3 text-[17px] font-bold">{t}</p>
                <p className="mt-1.5 text-[14px] font-medium leading-snug">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-[14px] font-medium">
            Por ejemplo: un libro de {formatPrice(listPrice(18000))} pagado con transferencia te regala {formatPrice(listPrice(18000) - 18000)}. Los regalos se van sumando compra tras compra.
          </p>
        </div>
      </section>
      <WaveDivider top="cream" bottom="forest" variant={2} />

      <section aria-labelledby="canjes" className="section-pad bg-forest text-cream">
        <div className="container-site">
          <h2 id="canjes" className="display t-section">
            Canjealo por.
          </h2>
          <p className="lede mt-4 !max-w-[48ch]">Un regalo por compra. Elegís cuál en el checkout, con tu código.</p>
          <CanjeCards className="mt-8" />
        </div>
      </section>
      <WaveDivider top="forest" bottom="cream" variant={0} />

      <section id="saldo" aria-labelledby="saldo-title" className="section-pad scroll-mt-6 bg-cream text-ink">
        <div className="container-site grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <h2 id="saldo-title" className="display t-section text-brick">
              Ver mis regalos.
            </h2>
            <p className="mt-3 text-[15px] font-medium">Escribí el código que te llegó por mail.</p>
            <div className="mt-6">
              <SaldoForm />
            </div>
          </div>

          <div className="legal-prose md:col-span-6">
            <h2>Bases y condiciones</h2>
            <ul>
              <li>
                Promoción válida para compras hechas en elbauldeloslibros.com.ar hasta el {PROMO_FIN_TEXTO} de 2027 inclusive
                (hora de Argentina).
              </li>
              <li>
                Durante la promoción todos los libros tienen un precio único. Pagando con transferencia se suma como regalo la
                diferencia con el precio con transferencia habitual (alrededor del 10% de los libros, sin contar el envío). Las compras con Mercado Pago no suman regalos.
              </li>
              <li>Los regalos se acreditan cuando confirmamos el pago. Si el pedido se cancela, sus regalos se descuentan.</li>
              <li>
                Se canjea un regalo por compra:{' '}
                {CANJES.map((c, i) => `${c.titulo.toLowerCase()} (${formatPrice(c.costo)} en regalos)${i < CANJES.length - 1 ? ', ' : ''}`)}. El
                regalo no puede dejar el pedido en $ 0.
              </li>
              <li>Los regalos se pueden canjear hasta el {CANJE_FIN_TEXTO}. No se cambian por dinero ni generan intereses.</li>
              <li>
                El código es personal: quien lo tenga puede usar los regalos. Si se canjea en un pedido que después se cancela,
                los regalos vuelven al baúl.
              </li>
              <li>
                Dudas: escribinos por WhatsApp al {WHATSAPP_DISPLAY}. Ver también los <Link href="/terminos">términos y condiciones</Link>.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
