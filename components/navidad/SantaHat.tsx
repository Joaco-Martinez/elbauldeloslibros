/** Gorrito navideño (para apoyar sobre la "E" del logo durante la promo). Decorativo. */
export function SantaHat({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 64 52" className={`pointer-events-none ${className}`}>
      {/* Cuerpo del gorro: cae hacia la derecha, con la punta doblada */}
      <path
        d="M8,40 C10,24 20,10 34,8 C44,6 52,12 56,22 C52,20 47,20 44,24 C46,30 48,35 50,40 Z"
        fill="var(--color-rust)"
        stroke="var(--color-cream)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M20,22 C26,14 34,11 42,12" fill="none" stroke="var(--color-brick)" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      {/* Pompón */}
      <circle cx="56" cy="25" r="6.5" fill="var(--color-cream)" stroke="var(--color-beige)" strokeWidth="1.5" />
      {/* Borde de piel */}
      <rect x="3" y="36" width="52" height="12" rx="6" fill="var(--color-cream)" stroke="var(--color-beige)" strokeWidth="1.5" />
      <path d="M10,42 h4 M20,41 h3 M30,43 h4 M41,41 h3" stroke="var(--color-beige)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
