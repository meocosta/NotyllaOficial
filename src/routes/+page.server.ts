import { dev } from '$app/env';
import { BLING_ACCESS_TOKEN } from '$app/env/private';
import { ErroBling, listarPedidosDoPeriodo } from '../lib/server/bling';
import type { PageServerLoad } from './$types';

const diaEmMs = 86_400_000;
const calendario = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

function hojeEmSaoPaulo() {
    const partes = calendario.formatToParts(new Date());
    const pegar = (tipo: string) => partes.find(({ type }) => tipo === type)?.value;
    return [pegar('year'), pegar('month'), pegar('day')].join('-');
}

function dataValida(data: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data.startsWith('0000')) return false;
    const ms = Date.parse(data);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === data;
}

export const load: PageServerLoad = async ({ url, setHeaders }) => {
    setHeaders({ 'cache-control': 'private, no-store' });

    const hoje = hojeEmSaoPaulo();
    const inicioPadrao = new Date(Date.parse(hoje) - 6 * diaEmMs).toISOString().slice(0, 10);
    const entradaInicio = url.searchParams.get('dataInicial') ?? inicioPadrao;
    const entradaFim = url.searchParams.get('dataFinal') ?? hoje;
    const inicioValido = dataValida(entradaInicio);
    const fimValido = dataValida(entradaFim);
    const filtro = {
        dataInicial: inicioValido ? entradaInicio : inicioPadrao,
        dataFinal: fimValido ? entradaFim : hoje
    };
    const falha = (erro: string) => ({ filtro, pedidos: null, erro });

    if (!inicioValido || !fimValido) return falha('Escolha duas datas válidas.');
    if (entradaInicio > entradaFim) return falha('A data inicial não pode ser depois da final.');
    if (Date.parse(entradaFim) - Date.parse(entradaInicio) > 365 * diaEmMs) {
        return falha('Escolha um intervalo de até um ano.');
    }
    // A página ainda não tem login: não mostrar dados reais na versão pública.
    if (!dev) return falha('A lista de pedidos está disponível apenas no teste local.');
    if (!BLING_ACCESS_TOKEN) return falha('Configure o token do Bling para ver os pedidos.');

    try {
        // Busca só os resumos do período; a tela consulta as modalidades em sequência depois.
        const pedidos = await listarPedidosDoPeriodo(BLING_ACCESS_TOKEN, filtro);
        // No Bling desta loja, valor 0 identifica Em aberto. Filtramos antes de consultar as modalidades.
        const pedidosEmAberto = pedidos.filter((pedido) => pedido.situacao?.valor === 0);
        return {
            filtro,
            erro: null,
            pedidos: pedidosEmAberto.map(({ id, numero, data, total, contato }) => ({
                id, numero, data, total,
                nomeCliente: contato?.nome ?? null
            }))
        };
    } catch (erro) {
        if (erro instanceof ErroBling && erro.status === 401) {
            return falha('O Bling recusou o token. Confira se ele ainda está válido.');
        }
        if (erro instanceof ErroBling && erro.status === 429) {
            return falha('O Bling limitou temporariamente as consultas. Tente de novo em instantes.');
        }
        return falha('Não foi possível carregar os pedidos desse período. Tente um intervalo menor ou consulte de novo.');
    }
};
