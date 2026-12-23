import type { Datos, Periodo, Resumen } from '@/lib/finanzas/metricas';

export const VISTAS = {
  resumen: 'Resumen',
  ventas: 'Ventas',
  publicidad: 'Publicidad',
  stock: 'Stock',
  clientes: 'Clientes',
  meta: 'Meta y ajustes',
} as const;
export type Vista = keyof typeof VISTAS;
/** El stock y la meta muestran siempre el momento actual: no dependen del período. */
export const SIN_PERIODO: Vista[] = ['stock', 'meta'];

export interface VistaProps {
  datos: Datos;
  p: Periodo;
  r: Resumen;
  /** Mismo resumen, del período anterior. */
  prev: Resumen;
}
