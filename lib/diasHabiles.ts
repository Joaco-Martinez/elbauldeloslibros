/** Días en que no se despacha (además de sábados y domingos), AAAA-MM-DD. */
const FERIADOS = new Set(['2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-24', '2027-03-26', '2027-04-02']);
export const diaArgentino = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Cordoba' });

/** Días hábiles que pasaron desde un día (sin contarlo) hasta otro (contándolo). */
export function diasHabiles(desde: number, hasta: number): number {
  const fin = diaArgentino(hasta);
  const d = new Date(`${diaArgentino(desde)}T12:00:00Z`);
  let n = 0;
  while (d.toISOString().slice(0, 10) < fin) {
    d.setUTCDate(d.getUTCDate() + 1);
    const finde = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    if (!finde && !FERIADOS.has(d.toISOString().slice(0, 10))) n++;
  }
  return n;
}
