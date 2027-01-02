/**
 * Formato de los mensajes de Instagram. Instagram no interpreta la negrita de Markdown (se verían los asteriscos):
 * el agente marca **así** y al mandar se cambia por letras Unicode en negrita (𝗛𝗮𝗿𝗿𝘆), que se ven igual en cualquier celular.
 * En el historial y en el panel se guarda el texto común.
 */

const MARCA = /\*\*([^*\n]+)\*\*/g;
/** Solo precios ($145.000) o nombres cortos sin tildes (las letras con tilde no existen en negrita). Nunca alias, CBU, códigos, mails ni links. */
const SE_PUEDE = /^(?:\$\s?\d[\d.]*|[A-Za-z][A-Za-z ]{0,39})$/;

const letra = (c: string) => {
  const n = c.charCodeAt(0);
  if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1d5d4 + n - 65);
  if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1d5ee + n - 97);
  if (c >= '0' && c <= '9') return String.fromCodePoint(0x1d7ec + n - 48);
  return c;
};

/** Texto común, sin las marcas de negrita. */
export const sinNegrita = (text: string) => text.replace(MARCA, '$1');

/** Cambia las marcas **así** por letras en negrita; lo que no conviene resaltar queda como texto común. */
export const conNegrita = (text: string) =>
  text.replace(MARCA, (_, t: string) => (SE_PUEDE.test(t.trim()) ? [...t].map(letra).join('') : t));

/** Para comparar textos sin importar la negrita (NFKC la vuelve a letras comunes). */
export const textoPlano = (text: string) => text.normalize('NFKC').trim();
