import { CANJES, type CanjeId } from '@/lib/navidad';
import { formatPrice } from '@/lib/formatPrice';
import { Sticker, type StickerVariant } from '@/components/ui/Sticker';

const ICON: Record<CanjeId, StickerVariant> = { envio: 'star', descuento: 'holly', libro: 'gift' };

/** Las tres opciones del catálogo de regalos, como tarjetas crema. */
export function CanjeCards({ className = '' }: { className?: string }) {
  return (
    <ul className={`grid gap-3 sm:grid-cols-3 md:gap-4 ${className}`}>
      {CANJES.map((c, i) => (
        <li key={c.id} className="relative flex flex-col rounded-card bg-cream p-5 text-ink md:p-6">
          <Sticker variant={ICON[c.id]} size={52} rotate={i % 2 ? 8 : -8} className="-right-2 -top-4" delay={i * 0.8} />
          <p className="text-[12px] font-bold uppercase tracking-wide text-brick">Con {formatPrice(c.costo)} en regalos</p>
          <p className="display mt-2 text-[28px] text-forest md:text-[32px]">{c.titulo}</p>
          <p className="mt-2 text-[14px] font-medium leading-snug">{c.detalle}</p>
        </li>
      ))}
    </ul>
  );
}
