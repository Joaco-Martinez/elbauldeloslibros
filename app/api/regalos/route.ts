import { NextResponse } from 'next/server';
import { CANJE_FIN_TEXTO, canjeAbierto, normalizarCodigo } from '@/lib/navidad';
import { baulDe, emailDeCodigo } from '@/lib/regalos';

/** Consulta del baúl de regalos con el código (checkout y página /regalos). No devuelve el email. */
export async function POST(request: Request) {
  let body: { codigo?: unknown };
  try {
    body = (await request.json()) as { codigo?: unknown };
  } catch {
    return NextResponse.json({ error: 'Consulta inválida.' }, { status: 400 });
  }
  if (typeof body.codigo !== 'string' || body.codigo.length > 40) {
    return NextResponse.json({ error: 'Escribí tu código de regalos.' }, { status: 400 });
  }
  const owner = await emailDeCodigo(body.codigo);
  if (!owner) {
    // Una pausa corta para que no convenga probar códigos al azar.
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: 'No encontramos ese código. Revisalo: tiene la forma BAUL-XXXXXX.' }, { status: 404 });
  }
  const baul = await baulDe(owner);
  return NextResponse.json({
    codigo: normalizarCodigo(body.codigo),
    ...baul,
    abierto: canjeAbierto(),
    vence: CANJE_FIN_TEXTO,
  });
}
