import type { CSSProperties } from 'react';

/** star, holly y gift: los de Navidad (lib/navidad.ts). */
export type StickerVariant = 'sun' | 'checker' | 'pinwheel' | 'flower' | 'star' | 'holly' | 'gift';

interface StickerProps {
  variant: StickerVariant;
  /** Ancho en px en desktop (en mobile se reduce al 72%). */
  size?: number;
  /** Rotación en grados (-15 a 15). */
  rotate?: number;
  /** Posicionamiento absoluto (top/left/etc). */
  className?: string;
  float?: boolean;
  /** Retraso de la animación, en segundos. */
  delay?: number;
  /** Para usar en línea (ej. separador de la marquesina). */
  inline?: boolean;
  /** Sin contorno cream de troquel. */
  plain?: boolean;
}

const C = {
  cream: { fill: 'var(--color-cream)' },
  rust: { fill: 'var(--color-rust)' },
  orange: { fill: 'var(--color-orange)' },
  mustard: { fill: 'var(--color-mustard)' },
};

function starPoints(n: number, rOut: number, rIn: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

const ring = (count: number, dist: number) =>
  Array.from({ length: count }, (_, i) => {
    const a = (Math.PI * 2 * i) / count - Math.PI / 2;
    return { cx: 50 + dist * Math.cos(a), cy: 50 + dist * Math.sin(a) };
  });

const SUN = starPoints(12, 44, 32);
const STAR = starPoints(5, 46, 20);
const STAR_IN = starPoints(5, 30, 13);
// Hoja de acebo: punta afilada con bordes ondulados (apunta hacia la derecha; se rota para cada hoja).
const HOLLY_LEAF = 'M50,50 C55,40 62,44 66,36 C70,42 76,38 82,32 C82,40 88,44 94,46 C88,50 88,56 94,62 C86,62 82,66 82,74 C76,68 70,70 66,64 C62,58 56,60 50,50 Z';
const PETALS_8 = ring(8, 27);
const PETALS_5 = ring(5, 21);

function wedge(i: number, total: number, r: number) {
  const a0 = (Math.PI * 2 * i) / total - Math.PI / 2;
  const a1 = (Math.PI * 2 * (i + 1)) / total - Math.PI / 2;
  const p = (a: number) => `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`;
  return `M50,50 L${p(a0)} A${r},${r} 0 0 1 ${p(a1)} Z`;
}

function Shape({ variant, plain }: { variant: StickerVariant; plain: boolean }) {
  const outline = !plain;
  switch (variant) {
    case 'sun':
      return (
        <>
          {outline && (
            <polygon points={SUN} style={C.cream} stroke="var(--color-cream)" strokeWidth="12" strokeLinejoin="round" />
          )}
          <polygon points={SUN} style={C.mustard} stroke="var(--color-mustard)" strokeWidth="5" strokeLinejoin="round" />
          <circle cx="50" cy="50" r="17" style={C.orange} />
        </>
      );
    case 'checker':
      return (
        <>
          {outline && (
            <g style={C.cream} stroke="var(--color-cream)" strokeWidth="7">
              {PETALS_8.map((p, i) => (
                <circle key={i} cx={p.cx} cy={p.cy} r="15" />
              ))}
              <circle cx="50" cy="50" r="25" />
            </g>
          )}
          <g fill="url(#bdl-checker)">
            {PETALS_8.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r="15" />
            ))}
            <circle cx="50" cy="50" r="25" />
          </g>
        </>
      );
    case 'pinwheel':
      return (
        <>
          {outline && <circle cx="50" cy="50" r="48" style={C.cream} />}
          <circle cx="50" cy="50" r="44" style={C.orange} />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={wedge(i, 8, 36)} style={i % 2 === 0 ? C.cream : C.orange} />
          ))}
          <circle cx="50" cy="50" r="5" style={C.cream} />
        </>
      );
    case 'star':
      return (
        <>
          {outline && <polygon points={STAR} style={C.cream} stroke="var(--color-cream)" strokeWidth="12" strokeLinejoin="round" />}
          <polygon points={STAR} style={C.mustard} stroke="var(--color-mustard)" strokeWidth="5" strokeLinejoin="round" />
          <polygon points={STAR_IN} style={C.cream} opacity="0.55" />
        </>
      );
    case 'holly':
      return (
        <>
          {outline && (
            <g style={C.cream} stroke="var(--color-cream)" strokeWidth="10" strokeLinejoin="round">
              <path d={HOLLY_LEAF} transform="rotate(200 50 50) translate(2 0)" />
              <path d={HOLLY_LEAF} transform="rotate(-20 50 50) translate(2 0)" />
              <circle cx="44" cy="40" r="11" />
              <circle cx="58" cy="38" r="11" />
              <circle cx="51" cy="52" r="11" />
            </g>
          )}
          <path d={HOLLY_LEAF} fill="var(--color-leaf)" transform="rotate(200 50 50) translate(2 0)" />
          <path d={HOLLY_LEAF} fill="var(--color-moss)" transform="rotate(-20 50 50) translate(2 0)" />
          <circle cx="44" cy="40" r="9" style={C.rust} />
          <circle cx="58" cy="38" r="9" style={C.rust} />
          <circle cx="51" cy="52" r="9" style={C.rust} />
          <circle cx="41" cy="37" r="2.5" style={C.cream} opacity="0.7" />
        </>
      );
    case 'gift':
      return (
        <>
          {outline && <rect x="8" y="26" width="84" height="70" rx="10" style={C.cream} />}
          {outline && <circle cx="38" cy="24" r="16" style={C.cream} />}
          {outline && <circle cx="62" cy="24" r="16" style={C.cream} />}
          <rect x="14" y="32" width="72" height="58" rx="7" style={C.rust} />
          <rect x="14" y="32" width="72" height="16" rx="5" fill="var(--color-brick)" />
          <rect x="44" y="32" width="12" height="58" style={C.mustard} />
          <path d="M50,32 C40,10 22,16 30,28 C33,32 44,32 50,32 Z" fill="none" stroke="var(--color-mustard)" strokeWidth="7" strokeLinejoin="round" />
          <path d="M50,32 C60,10 78,16 70,28 C67,32 56,32 50,32 Z" fill="none" stroke="var(--color-mustard)" strokeWidth="7" strokeLinejoin="round" />
        </>
      );
    case 'flower':
      return (
        <>
          {outline && (
            <g style={C.cream} stroke="var(--color-cream)" strokeWidth="8">
              {PETALS_5.map((p, i) => (
                <circle key={i} cx={p.cx} cy={p.cy} r="17" />
              ))}
            </g>
          )}
          <g style={C.rust}>
            {PETALS_5.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r="17" />
            ))}
          </g>
          <circle cx="50" cy="50" r="11" style={C.mustard} />
        </>
      );
  }
}

export function Sticker({
  variant,
  size = 44,
  rotate = 0,
  className = '',
  float = true,
  delay = 0,
  inline = false,
  plain = false,
}: StickerProps) {
  const style = { '--s': `${size}px`, '--r': `${rotate}deg`, '--d': `${delay}s` } as CSSProperties;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="-6 -6 112 112"
      className={`sticker ${inline ? 'sticker--inline' : ''} ${float && !inline ? 'sticker--float' : ''} ${className}`}
      style={style}
    >
      <Shape variant={variant} plain={plain} />
    </svg>
  );
}
