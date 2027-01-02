/**
 * Sagas: se venden por fuera del carrito. Salen del proveedor (San Salvador de Jujuy) por Andreani, no suman regalos,
 * tienen sus propios plazos y el pedido se cierra por WhatsApp.
 * El bot de Instagram toma de acá las sagas y sus precios; lo que dice de cada edición está en lib/instagram/agent.ts (SAGAS_BOT).
 * OJO: los costos y plazos de envío del bot están aparte, en ENVIO_SAGAS de ese archivo. Si cambian, cambiar los dos.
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
  },
  {
    id: 'harry-potter-caja-azul',
    tapas: 'potter-azul',
    nombre: 'Harry Potter en caja azul',
    autora: 'J. K. Rowling',
    formato: 'Tapa dura con sobrecubierta, en caja',
    bajada: 'Los 7 libros en tapa dura, cada uno con su sobrecubierta ilustrada, y la caja azul para guardarlos todos juntos.',
    precio: 145000,
    enCuotas: 181939,
    libros: [
      'La piedra filosofal',
      'La cámara secreta',
      'El prisionero de Azkaban',
      'El cáliz de fuego',
      'La Orden del Fénix',
      'El misterio del príncipe',
      'Las Reliquias de la Muerte',
    ],
  },
  {
    id: 'villanos-de-disney',
    tapas: 'villanos',
    nombre: 'Villanos de Disney',
    autora: 'Serena Valentino',
    formato: 'Tapa dura, en box',
    bajada: 'Maléfica, Úrsula, Cruella, Hades y compañía: los 12 libros juntos en su box, con el otro lado de los cuentos que ya conocés.',
    precio: 130000,
    enCuotas: 163116,
    libros: [
      'La más bella del reino',
      'La Bestia',
      'Pobre alma en desgracia',
      'La emperatriz del mal',
      'Sabia es mamá',
      'Las hermanas perversas',
      'Todo un espanto',
      'Corazón de piedra',
      'Nunca, nunca',
      'Fuego y destino',
      'Matar a la Bestia',
      'Un corazón roto',
    ],
  },
];

/** En true se muestran en la web; en false quedan ocultas. */
export const SAGAS_PUBLICADAS: boolean = true;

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
