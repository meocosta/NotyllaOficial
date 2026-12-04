import type { Modalidade } from '../consultar-modalidades';

// Mesma regra para os cartões e para o sino. Só entram serviços já confirmados.
const expressas = new Set(['mercado envios flex', 'entrega direta']);

export function identificarModalidade(pedido: { transporte?: { volumes?: { servico?: unknown }[] } }): Modalidade {
    const volumes = pedido.transporte?.volumes;
    const servicos = (Array.isArray(volumes) ? volumes : []).flatMap((volume) => {
        const servico = volume?.servico;
        return typeof servico === 'string' && servico.trim() ? [servico.trim()] : [];
    });
    const tipo = servicos.some((servico) => expressas.has(servico.toLowerCase()))
        ? 'expressa'
        : servicos.length ? 'outra' : 'pendente';
    return { tipo, servicos: [...new Set(servicos)] };
}
