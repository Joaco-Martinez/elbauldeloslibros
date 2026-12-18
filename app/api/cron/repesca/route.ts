import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/adminAuth';
import { repescar } from '@/lib/instagram/repesca';
import { getOrigin } from '@/lib/origin';
import { safeEqual } from '@/lib/tokenCompare';

/**
 * Repesca de Instagram (lib/instagram/repesca.ts). La llama cada hora .github/workflows/repesca.yml
 * con "Authorization: Bearer <CRON_SECRET>". También se puede abrir con la sesión del panel.
 */
export const maxDuration = 300;

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get('authorization') ?? '';
  const byCron = Boolean(secret) && safeEqual(auth, `Bearer ${secret}`);
  if (!byCron && !(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await repescar(await getOrigin())) });
}

export const GET = handle;
export const POST = handle;
