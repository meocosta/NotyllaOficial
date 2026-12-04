import { dev } from '$app/env';
import { BLING_ACCESS_TOKEN } from '$app/env/private';
import { ErroBling, getOne } from '../../../../../lib/server/bling';
import type { RequestHandler } from './$types';

import { identificarModalidade } from '../../../../../lib/server/modalidade';
const headers = { 'cache-control': 'private, no-store' };

// O navegador envia só o ID. O token é lido aqui, no servidor.
export const GET: RequestHandler = async ({ params }) => {
    // Mesma proteção da lista: por enquanto, os pedidos só aparecem no teste local.
    if (!dev) return Response.json({ erro: 'Disponível apenas no teste local.' }, { status: 404, headers });
    if (!/^[1-9]\d{0,19}$/.test(params.id)) {
        return Response.json({ erro: 'ID de pedido inválido.' }, { status: 400, headers });
    }
    if (!BLING_ACCESS_TOKEN) {
        return Response.json({ erro: 'Configure o token do Bling primeiro.' }, { status: 503, headers });
    }

    try {
        const pedido = await getOne(params.id, BLING_ACCESS_TOKEN);
        // Retorna só a modalidade, sem repassar os outros dados do pedido.
        return Response.json(identificarModalidade(pedido), { headers });
    } catch (erro) {
        if (erro instanceof ErroBling && erro.status === 429) {
            return Response.json({ erro: 'O Bling limitou as consultas. Aguarde um instante e tente de novo.' }, {
                status: 429,
                headers: { ...headers, 'retry-after': String(erro.tentarEm ?? 2) }
            });
        }
        const mensagem = erro instanceof ErroBling && erro.status === 401
            ? 'O Bling recusou o token. Confira se ele ainda está válido.'
            : erro instanceof ErroBling && erro.status === 404
                ? 'O Bling não encontrou esse pedido.'
                : 'Não deu para consultar a modalidade. Tente de novo.';
        // O carregamento em lote para de tentar se o token não for aceito.
        const status = erro instanceof ErroBling && erro.status === 401 ? 401 : 502;
        return Response.json({ erro: mensagem }, { status, headers });
    }
};
