import { randomInt } from 'node:crypto';

/**
 * Código corto del pedido, para dictarlo o escribirlo a mano en /seguimiento.
 * Sin letras ni números que se confunden (0/O, 1/I/L). 6 caracteres = ~900 millones de combinaciones,
 * y /seguimiento limita los intentos, así que no se puede adivinar uno ajeno.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ORDER_CODE_LENGTH = 6;

export function newOrderCode(): string {
  let code = '';
  for (let i = 0; i < ORDER_CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** Lo que escribió el cliente → código limpio, o null si no puede ser un código. Acepta "baul-k7q2mx", "K7Q 2MX"… */
export function normalizeOrderCode(input: string): string | null {
  const clean = input
    .toUpperCase()
    .replace(/^\s*BAUL[\s-]*/, '')
    .replace(/[\s-]/g, '');
  if (clean.length !== ORDER_CODE_LENGTH) return null;
  return [...clean].every((c) => ALPHABET.includes(c)) ? clean : null;
}
