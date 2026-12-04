import { createHash, timingSafeEqual } from 'node:crypto';
import { BLING_ACCESS_TOKEN, NOTYLLA_ALERT_KEY } from '$app/env/private';
import { filaConfigurada, listarAlertas, processarProximoPedido } from '../../../lib/server/fila-alertas';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'private, no-store' };
const hash = (valor: string) => createHash('sha256').update(valor).digest();

export const POST: RequestHandler = async ({ request }) => {
    // Esta rota é separada da lista local e não revela pedido, cliente ou token do Bling.
    if (!NOTYLLA_ALERT_KEY || NOTYLLA_ALERT_KEY.length < 24 || !BLING_ACCESS_TOKEN || !filaConfigurada()) {
        return Response.json({ erro: 'Configure a chave de alertas, o token do Bling e a fila no Vercel.' }, { status: 503, headers });
    }

    const chave = request.headers.get('X-Notylla-Key') ?? '';
    if (!timingSafeEqual(hash(chave), hash(NOTYLLA_ALERT_KEY))) {
        return Response.json({ erro: 'Chave de alertas inválida.' }, { status: 401, headers });
    }

    try {
        // Uma consulta por rodada. Sem pedido novo, não chama a API do Bling.
        const aviso = await processarProximoPedido(BLING_ACCESS_TOKEN);
        const alertas = await listarAlertas();
        return Response.json({ alertas, aviso }, { headers });
    } catch {
        return Response.json({ erro: 'Não foi possível consultar a fila de alertas.' }, { status: 502, headers });
    }
};
