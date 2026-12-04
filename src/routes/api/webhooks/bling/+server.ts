import { createHmac, timingSafeEqual } from 'node:crypto';
import { BLING_CLIENT_SECRET } from '$app/env/private';
import { filaConfigurada, guardarPedido } from '../../../../lib/server/fila-alertas';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
    if (!BLING_CLIENT_SECRET) return new Response(null, { status: 503 });

    const assinatura = request.headers.get('X-Bling-Signature-256') ?? '';
    if (!/^sha256=[a-f0-9]{64}$/i.test(assinatura)) return new Response(null, { status: 401 });

    // Valida o corpo original, antes de interpretar ou guardar o evento.
    const tamanhoMaximo = 256_000;
    if (Number(request.headers.get('content-length')) > tamanhoMaximo) {
        return new Response(null, { status: 413 });
    }
    const corpo = Buffer.from(await request.arrayBuffer());
    if (corpo.length > tamanhoMaximo) return new Response(null, { status: 413 });
    const esperada = createHmac('sha256', BLING_CLIENT_SECRET).update(corpo).digest();
    const recebida = Buffer.from(assinatura.slice(7), 'hex');
    if (!timingSafeEqual(esperada, recebida)) return new Response(null, { status: 401 });

    let evento: { event?: unknown; data?: { id?: unknown } } | null;
    try {
        evento = JSON.parse(corpo.toString('utf8'));
    } catch {
        return new Response(null, { status: 400 });
    }
    if (evento?.event !== 'order.created') return Response.json({ recebido: true, ignorado: true });

    const id = evento.data?.id;
    const idPedido = typeof id === 'string' || (typeof id === 'number' && Number.isSafeInteger(id)) ? String(id) : '';
    if (!/^[1-9]\d{0,19}$/.test(idPedido)) return new Response(null, { status: 400 });
    if (!filaConfigurada()) return Response.json({ erro: 'Fila de alertas não configurada.' }, { status: 503 });

    try {
        // Confirma só depois de guardar o ID. O detalhe é consultado fora do webhook.
        await guardarPedido(idPedido);
        return Response.json({ recebido: true }, { status: 202 });
    } catch {
        // Um erro temporário deixa o Bling reenviar o evento, em vez de perdê-lo.
        return new Response(null, { status: 503 });
    }
};
