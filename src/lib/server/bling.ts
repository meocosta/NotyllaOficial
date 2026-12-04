const BASE_PEDIDOS = 'https://api.bling.com.br/Api/v3/pedidos/vendas';
// Meio segundo entre o início de duas chamadas deixa margem no limite do Bling.
const INTERVALO_MS = 500;
let fila: Promise<unknown> = Promise.resolve();
let proximaConsulta = 0;
let bloqueadoAte = 0;

export class ErroBling extends Error {
    constructor(public readonly status: number, public readonly tentarEm?: number) {
        super('O Bling respondeu com HTTP ' + status);
    }
}

// Retry-After pode informar quantos segundos aguardar ou uma data.
function lerEspera(cabecalho: string | null) {
    if (cabecalho === null) return 2_000;
    const valor = /^\d+$/.test(cabecalho)
        ? Number(cabecalho) * 1_000
        : Date.parse(cabecalho) - Date.now();
    return Number.isFinite(valor) ? Math.max(1_000, valor) : 2_000;
}

// A lista e os detalhes dividem o mesmo limite no Bling.
function consultarBling(url: string | URL, token: string): Promise<unknown> {
    // Cada chamada começa só quando a anterior termina, inclusive se falhar.
    const consulta = fila.then(async () => {
        const restante = bloqueadoAte - Date.now();
        if (restante > 0) throw new ErroBling(429, Math.ceil(restante / 1_000));

        const espera = proximaConsulta - Date.now();
        if (espera > 0) await new Promise((resolve) => setTimeout(resolve, espera));
        proximaConsulta = Date.now() + INTERVALO_MS;
        const resposta = await fetch(url, {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            signal: AbortSignal.timeout(10_000)
        });
        if (resposta.status === 429) {
            const pausa = lerEspera(resposta.headers.get('Retry-After'));
            bloqueadoAte = Date.now() + pausa;
            throw new ErroBling(429, Math.ceil(pausa / 1_000));
        }
        if (!resposta.ok) throw new ErroBling(resposta.status);
        return resposta.json();
    });
    // Uma consulta que falha não impede que a fila continue.
    fila = consulta.catch(() => undefined);
    return consulta;
}

// getOne consulta um pedido pelo ID interno e tira o detalhe de dentro de data.
export async function getOne(id: string, token: string) {
    const resultado = await consultarBling(BASE_PEDIDOS + '/' + encodeURIComponent(id), token) as {
        data?: { transporte?: { volumes?: { servico?: unknown }[] } };
    } | null;
    if (!resultado?.data || typeof resultado.data !== 'object') {
        throw new Error('Formato de detalhe inesperado.');
    }
    return resultado.data;
}

type PedidoResumo = {
    id: number;
    numero: number;
    contato?: { nome?: string };
    situacao?: { valor?: number };
    data: string;
    total: number;
};

type FiltroPedidos = { dataInicial: string; dataFinal: string };
const POR_PAGINA = 100;

export async function getAll(
    token: string, pagina = 1, filtro?: FiltroPedidos
): Promise<{ data: PedidoResumo[] }> {
    // getAll consulta uma página de resumos, sem chamar getOne para cada pedido.
    const url = new URL(BASE_PEDIDOS);
    url.searchParams.set('pagina', String(pagina));
    url.searchParams.set('limite', String(POR_PAGINA));
    if (filtro) {
        url.searchParams.set('dataInicial', filtro.dataInicial);
        url.searchParams.set('dataFinal', filtro.dataFinal);
    }
    const resultado = await consultarBling(url, token) as { data?: PedidoResumo[] } | null;
    if (!Array.isArray(resultado?.data)) throw new Error('Formato de lista inesperado.');
    return { data: resultado.data };
}

export async function listarPedidosDoPeriodo(token: string, filtro: FiltroPedidos) {
    // O Map usa o ID como chave para não repetir pedidos entre páginas.
    const pedidos = new Map<number, PedidoResumo>();
    for (let pagina = 1; pagina <= 100; pagina++) {
        const { data } = await getAll(token, pagina, filtro);
        let novos = 0;
        for (const pedido of data) {
            if (!pedidos.has(pedido.id)) novos++;
            pedidos.set(pedido.id, pedido);
        }
        if (data.length < POR_PAGINA) return [...pedidos.values()];
        if (novos === 0) break;
    }
    throw new Error('Não foi possível carregar todas as páginas do período.');
}
