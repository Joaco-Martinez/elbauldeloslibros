import { CANJE_FIN_TEXTO, isNavidad, PROMO_FIN_TEXTO } from '@/lib/navidad';
import { Button } from '@/components/ui/Button';
import { Sticker } from '@/components/ui/Sticker';
import { WaveDivider } from '@/components/ui/WaveDivider';
import { CanjeCards } from './CanjeCards';

/** Bloque de Inicio con la promo de Navidad: qué es, el catálogo de regalos y cuánto falta. Solo durante la promo. */
export function RegalosHome() {
  if (!isNavidad()) return null;
  return (
    <>
      <section aria-labelledby="baul-regalos" className="section-pad relative bg-forest text-cream">
        <div className="container-site">
          <div className="grid items-end gap-8 md:grid-cols-12">
            <div className="relative md:col-span-7">
              <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-mustard px-3.5 py-1.5 text-[13px] font-bold text-forest md:text-[14px]">
                <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-brick" />
                Navidad en el Baúl · hasta el {PROMO_FIN_TEXTO}
              </p>
              <h2 id="baul-regalos" className="display t-section">
                Tu baúl
                <br />
                de regalos.
              </h2>
              <Sticker variant="star" size={48} rotate={12} className="left-[52%] top-[30%] md:left-[44%]" />
              <p className="lede mt-5 !max-w-[46ch]">
                Esta Navidad el 10% de pagar con transferencia no se descuenta: <strong className="text-mustard">te lo regalamos</strong>.
                Se suma a tu baúl con cada compra y lo canjeás cuando quieras, hasta el {CANJE_FIN_TEXTO}.
              </p>
            </div>
            <ol className="grid gap-3 text-[14px] font-medium md:col-span-5 md:text-[15px]">
              {[
                ['1', 'Comprá y pagá con transferencia.'],
                ['2', 'Cuando confirmamos el pago, te llega por mail tu código con los regalos sumados.'],
                ['3', 'En tu próxima compra escribí el código y elegí tu regalo.'],
              ].map(([n, t]) => (
                <li key={n} className="flex items-start gap-3">
                  <span className="display grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mustard text-[18px] text-forest">{n}</span>
                  <span className="pt-1">{t}</span>
                </li>
              ))}
            </ol>
          </div>

          <p className="mt-10 text-[15px] font-bold md:mt-12 md:text-[16px]">Canjealo por:</p>
          <CanjeCards className="mt-4" />

          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="/regalos" variant="gold" className="h-12 px-6 text-[15px]">
              Cómo funciona
            </Button>
            <Button href="/regalos#saldo" variant="outline" className="h-12 px-6 text-[15px] text-cream">
              Ver mis regalos
            </Button>
          </div>
        </div>
      </section>
      <WaveDivider top="forest" bottom="cream" variant={2} />
    </>
  );
}
