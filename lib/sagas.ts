/**
 * Sagas: se venden por fuera del carrito. Salen del proveedor (San Salvador de Jujuy) por Andreani, no suman regalos,
 * tienen sus propios plazos y el pedido se cierra por WhatsApp.
 * OJO: el bot de Instagram tiene sus propios precios en lib/instagram/agent.ts (SAGAS). Si cambia uno, cambiar los dos.
 */

export type PagoSaga = 'transferencia' | 'cuotas';
export type EntregaSaga = 'sucursal' | 'domicilio';

export interface Saga {
  id: string;
  /** Prefijo de las tapas: public/images/sagas/<tapas>-1.jpg, -2.jpg… (en el orden de `libros`). */
  tapas: string;
  nombre: string;
  autora: string;
  formato: string;
  bajada: string;
  /** Pagando con transferencia. */
  precio: number;
  /** Total pagando en CUOTAS cuotas con Mercado Pago. */
  enCuotas: number;
  libros: string[];

  edicion: string | null;
}

export const CUOTAS = 3;

export const ENVIO_SAGA = {
  costo: { sucursal: 9000, domicilio: 13500 } satisfies Record<EntregaSaga, number>,
  despacho: '2 a 3 días hábiles',
  andreani: '3 a 4 días hábiles',
  origen: 'San Salvador de Jujuy',
};

export const SAGAS: Saga[] = [
  {
    id: 'los-juegos-del-hambre',
    tapas: 'juegos',
    nombre: 'Los Juegos del Hambre',
    autora: 'Suzanne Collins',
    formato: 'Tapa blanda, de bolsillo',
    bajada: 'La historia de Katniss y las dos precuelas: los 5 libros juntos, para leerla entera sin quedarte esperando el próximo.',
    precio: 78000,
    enCuotas: 97870,
    libros: ['Los juegos del hambre', 'En llamas', 'Sinsajo', 'Balada de pájaros cantores y serpientes', 'Amanecer en la cosecha'],
    edicion: null,
  },
  {
    id: 'harry-potter',
    tapas: 'potter',
    nombre: 'Harry Potter',
    autora: 'J. K. Rowling',
    formato: 'Tapa dura',
    bajada: 'De La piedra filosofal a Las Reliquias de la Muerte: los 7 libros juntos, para leerla por primera vez o volver a Hogwarts.',
    precio: 135000,
    enCuotas: 169391,
    libros: [
      'La piedra filosofal',
      'La cámara secreta',
      'El prisionero de Azkaban',
      'El cáliz de fuego',
      'La Orden del Fénix',
      'El misterio del príncipe',
      'Las Reliquias de la Muerte',
    ],
    edicion: null,
  },
];

/** Cambiar a true para mostrarlas en la web. No alcanza solo con esto: también hay que completar `edicion` en todas. */
const PUBLICAR: boolean = false;

export const SAGAS_PUBLICADAS = PUBLICAR && SAGAS.every((s) => s.edicion);

/** En la compu (npm run dev) se ven siempre, como borrador. En la web, solo publicadas. */
export const SAGAS_VISIBLES = SAGAS_PUBLICADAS || process.env.NODE_ENV === 'development';

export const getSaga = (id: string) => SAGAS.find((s) => s.id === id);
export const tapaSaga = (saga: Saga, i: number) => `/images/sagas/${saga.tapas}-${i + 1}.jpg`;
/** Valor de cada cuota, sin centavos (igual que lo dice el bot). */
export const valorCuota = (saga: Saga) => Math.floor(saga.enCuotas / CUOTAS);

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

/** Mensaje que se abre en WhatsApp, con lo que hace falta para tomar el pedido. */
export function mensajeSaga(saga: Saga, pago: PagoSaga, entrega: EntregaSaga): string {
  return [
    `Hola! Quiero la saga de ${saga.nombre} (${saga.libros.length} libros) 📚`,
    pago === 'transferencia'
      ? `Pago: transferencia (${pesos(saga.precio)})`
      : `Pago: ${CUOTAS} cuotas de ${pesos(valorCuota(saga))} (${pesos(saga.enCuotas)} en total)`,
    `Envío: ${entrega === 'sucursal' ? 'a sucursal de Andreani' : 'a domicilio por Andreani'}`,
    '',
    'Mis datos:',
    'Nombre y apellido: ',
    'DNI: ',
    'Dirección: ',
    'Ciudad: ',
    'Provincia: ',
    'Código postal: ',
    'Mail: ',
  ].join('\n');
}
