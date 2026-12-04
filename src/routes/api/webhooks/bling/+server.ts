import { createHmac, timingSafeEqual } from 'node:crypto';
import { BLING_CLIENT_SECRET } from '$app/env/private';

export async function POST({ request }: { request: Request }) {
  const secret = BLING_CLIENT_SECRET;
  if (!secret) return new Response(null, { status: 503 });

  const assinatura = request.headers.get('X-Bling-Signature-256') ?? '';
  if (!/^sha256=[a-f0-9]{64}$/i.test(assinatura)) {
    return new Response(null, { status: 401 });
  }

  const corpo = Buffer.from(await request.arrayBuffer());
  const esperada = createHmac('sha256', secret).update(corpo).digest();
  const recebida = Buffer.from(assinatura.slice(7), 'hex');

  if (!timingSafeEqual(esperada, recebida)) {
    return new Response(null, { status: 401 });
  }

  return Response.json({ recebido: true });
}