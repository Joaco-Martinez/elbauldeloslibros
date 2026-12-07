import { isNavidad } from '@/lib/navidad';

const COLORS = ['var(--color-mustard)', 'var(--color-cream)', 'var(--color-leaf)', 'var(--color-orange)'];
/** Ancho de una "comba" de cable, en px (se repite de lado a lado, así no se deforma en ningún ancho). */
const W = 220;
const H = 40;
const PER_SWAG = 5;

/**
 * Guirnalda de luces colgando de lado a lado (arriba de un hero). Solo durante la promo de Navidad.
 * Cable en curvas y lamparitas que titilan despacio (quietas con "reducir movimiento").
 */
export function Guirnalda({ id = 'guirnalda', className = '' }: { id?: string; className?: string }) {
  if (!isNavidad()) return null;
  const y = (x: number) => 4 + 16 * Math.sin((x / W) * Math.PI);
  const path = Array.from({ length: 23 }, (_, i) => {
    const x = (i * W) / 22;
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y(x).toFixed(1)}`;
  }).join(' ');
  const bulbs = Array.from({ length: PER_SWAG }, (_, i) => {
    const x = ((i + 0.5) * W) / PER_SWAG;
    return { x, y: y(x), color: COLORS[i % COLORS.length], delay: i * 0.7 };
  });
  return (
    <svg aria-hidden="true" focusable="false" className={`pointer-events-none absolute inset-x-0 top-0 h-10 w-full ${className}`}>
      <defs>
        <pattern id={id} width={W} height={H} patternUnits="userSpaceOnUse">
          <path d={path} fill="none" stroke="var(--color-forest)" strokeWidth="2" />
          {bulbs.map((b, i) => (
            <g key={i} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`}>
              <rect x="-3" y="-1" width="6" height="5" rx="1" fill="var(--color-forest)" />
              <ellipse className="guirnalda-bulb" cx="0" cy="10" rx="4.5" ry="7" fill={b.color} style={{ animationDelay: `${b.delay}s` }} />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height={H} fill={`url(#${id})`} />
    </svg>
  );
}
