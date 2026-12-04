export type Modalidade = { tipo: 'expressa' | 'outra' | 'pendente'; servicos: string[] };

type Resultado = { modalidade?: Modalidade; erro?: string };

// O servidor já espaça todas as chamadas ao Bling em pelo menos 500 ms.
// Aqui usamos for...of + await para pedir um detalhe por vez, sem Promise.all.
export async function consultarTodasModalidades(
    pedidos: { id: number }[],
    signal: AbortSignal,
    aoConsultar: (id: number, resultado: Resultado) => void
): Promise<string | null> {
    for (const { id } of pedidos) {
        if (signal.aborted) return null;
        const buscar = () => fetch('/api/pedidos/' + id + '/logistica', {
            signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)])
        });

        try {
            let resposta = await buscar();

            // Se a conta estiver acima do limite (inclusive por outro app), respeita Retry-After.
            if (resposta.status === 429) {
                const segundos = Number(resposta.headers.get('Retry-After') ?? 2);
                if (Number.isFinite(segundos) && segundos <= 30) {
                    await new Promise((resolve) => setTimeout(resolve, Math.max(1, segundos) * 1_000));
                    if (signal.aborted) return null;
                    resposta = await buscar(); // Só tenta esse pedido de novo uma vez.
                }
                if (resposta.status === 429) {
                    return 'O Bling ainda está limitando as consultas. Aguarde um pouco antes de tentar novamente.';
                }
            }

            const resultado = await resposta.json();
            if (signal.aborted) return null;
            if (resposta.status === 401 || resposta.status === 503) {
                return resultado.erro ?? 'Não foi possível conectar ao Bling.';
            }
            if (resposta.ok) {
                aoConsultar(id, { modalidade: resultado });
            } else {
                // Um pedido com erro não vira normal nem impede a consulta dos demais.
                aoConsultar(id, { erro: resultado.erro ?? 'Não foi possível consultar este pedido.' });
            }
        } catch {
            if (signal.aborted) return null;
            aoConsultar(id, { erro: 'Não foi possível consultar este pedido.' });
        }
    }
    return null;
}
