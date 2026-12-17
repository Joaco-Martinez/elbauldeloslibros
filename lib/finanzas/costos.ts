import { books, getBook, type Book } from '@/data/books';
import { loadCatalog } from '@/lib/catalog';
import { hashStore } from '@/lib/finanzas/store';

/**
 * Costo de cada libro (lo que te sale a vos comprarlo).
 * Si no está cargado, se estima: el precio con transferencia es el costo + 70%, así que costo ≈ precio / 1,7.
 * Se actualiza solo al marcar una compra como recibida (/admin/compras) y se puede cambiar a mano.
 */
export const MARGEN_ESTIMADO = 1.7;

const costosStore = hashStore<number>('costos');

export const costoEstimado = (book: Pick<Book, 'precioTransferencia'>) => Math.round(book.precioTransferencia / MARGEN_ESTIMADO);

/** Solo los costos cargados (sin estimar). */
export async function getCostMap(): Promise<Record<string, number>> {
  return costosStore.all();
}

/** Costo de todos los libros: cargado o estimado. */
export async function getCostos(): Promise<Record<string, { costo: number; estimado: boolean }>> {
  const [cargados] = await Promise.all([costosStore.all(), loadCatalog()]);
  return Object.fromEntries(
    books.map((b) => [b.id, cargados[b.id] ? { costo: cargados[b.id], estimado: false } : { costo: costoEstimado(b), estimado: true }]),
  );
}

export async function costoDe(id: string, cargados?: Record<string, number>): Promise<number> {
  const map = cargados ?? (await costosStore.all());
  if (map[id]) return map[id];
  const book = getBook(id);
  return book ? costoEstimado(book) : 0;
}

export async function setCosto(id: string, costo: number) {
  if (!Number.isFinite(costo) || costo <= 0) await costosStore.remove(id);
  else await costosStore.set(id, Math.round(costo));
}
