import type { Modalidade } from './consultar-modalidades';

type PedidoOrdenavel = { id: number; data: string; numero: number };
export type OrdemPedidos = 'modalidade' | 'data-desc' | 'data-asc';

const gruposModalidade = [
    { tipo: 'expressa', titulo: 'Expressos' },
    { tipo: 'outra', titulo: 'Outras modalidades' },
    { tipo: 'pendente', titulo: 'Modalidade a confirmar' }
] as const;

const nomes = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const chaveServico = (servico: string) => servico.trim().toLocaleLowerCase('pt-BR');

// Mostra os serviços que realmente vieram do Bling, sem repetir o mesmo nome.
export function listarServicos(pedidos: PedidoOrdenavel[], modalidades: Record<number, Modalidade>) {
    const servicos = new Map<string, string>();
    for (const { id } of pedidos) {
        for (const servico of modalidades[id]?.servicos ?? []) {
            servicos.set(chaveServico(servico), servico);
        }
    }
    return [...servicos.entries()]
        .sort((a, b) => nomes.compare(a[1], b[1]))
        .map(([chave, nome]) => ({ valor: 'servico:' + chave, nome }));
}

export function organizarPedidos<T extends PedidoOrdenavel>(
    pedidos: T[],
    modalidades: Record<number, Modalidade>,
    filtro: string,
    ordem: OrdemPedidos
) {
    const tipo = (id: number) => modalidades[id]?.tipo ?? 'pendente';

    // Primeiro filtra pelo grupo ou pelo nome exato de qualquer serviço do pedido.
    const filtrados = pedidos.filter(({ id }) => {
        if (filtro === 'todas') return true;
        if (filtro.startsWith('servico:')) {
            return modalidades[id]?.servicos.some((servico) => 'servico:' + chaveServico(servico) === filtro) ?? false;
        }
        return filtro === tipo(id);
    });

    // As datas chegam no formato YYYY-MM-DD, que também ordena certo como texto.
    const recentesPrimeiro = (a: T, b: T) => b.data.localeCompare(a.data) || b.numero - a.numero;
    if (ordem !== 'modalidade') {
        // Numa lista por data, a data tem prioridade sobre a modalidade.
        const comparar = ordem === 'data-asc' ? (a: T, b: T) => recentesPrimeiro(b, a) : recentesPrimeiro;
        return [{ titulo: null, itens: filtrados.sort(comparar) }];
    }

    // Por modalidade: expressos primeiro, depois outras modalidades e pendentes.
    // Dentro do grupo, aproxima serviços iguais e mostra os mais recentes primeiro no empate.
    return gruposModalidade.map(({ tipo: grupo, titulo }) => ({
        titulo,
        itens: filtrados.filter(({ id }) => tipo(id) === grupo).sort((a, b) => {
            const servicoA = modalidades[a.id]?.servicos[0] ?? '';
            const servicoB = modalidades[b.id]?.servicos[0] ?? '';
            return nomes.compare(servicoA, servicoB) || recentesPrimeiro(a, b);
        })
    })).filter(({ itens }) => itens.length);
}
