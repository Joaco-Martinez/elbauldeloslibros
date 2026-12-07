import Link from 'next/link';
import type { CSSProperties } from 'react';
import { isNavidad, PROMO_FIN } from '@/lib/navidad';
import { Sticker } from '@/components/ui/Sticker';
import { Countdown } from './Countdown';

/**
 * Cartel navideño que cuelga de la guirnalda del hero, con la cuenta regresiva de la promo.
 * Es lo primero que se ve: qué te regalamos y cuánto falta para que se termine.
 */
export function CartelNavidad({ className = '' }: { className?: string }) {
  if (!isNavidad()) return null;
  return (
    <div className={`relative inline-block ${className}`}>
      {/* Hilos que lo cuelgan de la guirnalda */}
      <span aria-hidden="true" className="absolute -top-10 left-[18%] h-10 w-[2px] bg-forest" />
      <span aria-hidden="true" className="absolute -top-10 right-[18%] h-10 w-[2px] bg-forest" />
      <div className="cartel-hamaca relative rounded-[20px] border-[3px] border-mustard bg-forest p-1.5 text-cream shadow-[0_8px_0_rgb(0_0_0/0.18)]">
        <div className="rounded-[14px] border-[1.5px] border-dashed border-mustard/70 px-4 pb-4 pt-3 md:px-5 md:pb-5">
          <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-mustard md:text-[13px]">¡Se termina la Navidad en el Baúl!</p>
          <p className="mt-1 text-[14px] font-bold leading-snug md:text-[15px]">
            Pagando con transferencia te regalamos el 10%
          </p>
          <Countdown until={PROMO_FIN} variant="boxes" className="mt-3 text-mustard" />
          <Link
            href="/regalos"
            className="focus-ring mt-3 inline-block rounded-sm text-[13px] font-bold underline underline-offset-2 hover:text-mustard"
            style={{ '--ring': 'var(--color-cream)' } as CSSProperties}
          >
            Cómo funcionan los regalos →
          </Link>
        </div>
        <Sticker variant="holly" size={54} rotate={-14} className="-left-5 -top-6" />
        <Sticker variant="star" size={40} rotate={10} className="-right-4 -bottom-4" delay={1.4} />
      </div>
    </div>
  );
}
