<script lang="ts">
    import { consultarTodasModalidades, type Modalidade } from '../lib/consultar-modalidades';
    import { listarServicos, organizarPedidos, type OrdemPedidos } from '../lib/organizar-pedidos';

    type Pedido = {
        id: number;
        numero: number;
        nomeCliente: string | null;
        data: string;
        total: number;
    };

    let { pedidos }: { pedidos: Pedido[] } = $props();
    let modalidades = $state<Record<number, Modalidade>>({});
    let erros = $state<Record<number, string>>({});
    let consultados = $state(0);
    let carregando = $state(true);
    let aviso = $state<string | null>(null);
    let tentativa = $state(0);

    let filtroModalidade = $state('todas');
    let ordem = $state<OrdemPedidos>('modalidade');

    // Só reorganiza o que já está carregado. Esses controles não chamam o Bling.
    let servicos = $derived(listarServicos(pedidos, modalidades));
    let grupos = $derived(organizarPedidos(pedidos, modalidades, filtroModalidade, ordem));

    // O efeito roda no navegador quando a lista chega, muda de período ou é refeita.
    // O cancelamento impede que uma lista antiga continue pedindo detalhes.
    $effect(() => {
        void tentativa; // Faz o botão de tentar novamente rodar este efeito.
        if (pedidos.length) return carregarModalidades(pedidos);
    });

    function carregarModalidades(lista: Pedido[]) {
        const controle = new AbortController();
        modalidades = {};
        erros = {};
        consultados = 0;
        aviso = null;
        carregando = true;
        filtroModalidade = 'todas'; // Um novo período pode ter serviços diferentes.

        void consultarTodasModalidades(lista, controle.signal, (id, resultado) => {
            if (resultado.modalidade) modalidades[id] = resultado.modalidade;
            if (resultado.erro) erros[id] = resultado.erro;
            consultados += 1;
        }).then((mensagem) => {
            if (controle.signal.aborted) return;
            aviso = mensagem;
            carregando = false;
        });

        return () => controle.abort();
    }
</script>

<!-- Um pedido sem modalidade confirmada nunca aparece como normal só por falta de dados. -->
{#if !pedidos.length}
    <p>Nenhum pedido em aberto neste período.</p>
{:else if carregando}
    <!-- O sino original e o contador ficam visíveis até a consulta do período terminar. -->
    <div class="carregamento">
        <img src="/notylla-sino-rose.svg" alt="Notylla" width="120" height="120" />
        <h2>Consultando modalidades...</h2>
        <progress value={consultados} max={pedidos.length} aria-label="Progresso da consulta"></progress>
        <p>{consultados} de {pedidos.length} pedidos processados</p>
        <p>O Notylla consulta um pedido por vez para respeitar o limite do Bling.</p>
    </div>
{:else}
    {#if aviso}
        <p role="alert">{aviso} Os pedidos não consultados ficaram em “Modalidade a confirmar”.</p>
        <button type="button" onclick={() => tentativa++}>Tentar novamente</button>
    {/if}
    <div class="controles-pedidos">
        <label>
            Modalidade
            <select bind:value={filtroModalidade}>
                <option value="todas">Todas as modalidades</option>
                <option value="expressa">Todos os expressos</option>
                <option value="outra">Outras modalidades</option>
                <option value="pendente">A confirmar</option>
                {#if servicos.length}
                    <optgroup label="Serviços do Bling">
                        {#each servicos as servico (servico.valor)}
                            <option value={servico.valor}>{servico.nome}</option>
                        {/each}
                    </optgroup>
                {/if}
            </select>
        </label>
        <label>
            Ordenar por
            <select bind:value={ordem}>
                <option value="modalidade">Modalidade (expressos primeiro)</option>
                <option value="data-desc">Data (mais recentes primeiro)</option>
                <option value="data-asc">Data (mais antigos primeiro)</option>
            </select>
        </label>
    </div>
    {#if !grupos.some(({ itens }) => itens.length)}
        <p>Nenhum pedido corresponde à modalidade selecionada.</p>
    {/if}
    {#each grupos as grupo (grupo.titulo)}
        {#if grupo.itens.length}
            {#if grupo.titulo}<h2>{grupo.titulo}</h2>{/if}
            <ul>
                {#each grupo.itens as pedido (pedido.id)}
                    {@const modalidade = modalidades[pedido.id]}
                    <!-- A classe e o selo só entram depois que a modalidade é confirmada como expressa. -->
                    <li class:pedido-expresso={modalidade?.tipo === 'expressa'}>
                        <div class="pedido-resumo">
                            <p>#{pedido.numero}</p>
                            <p>{pedido.data}</p>
                            <p>R$ {pedido.total.toFixed(2)}</p>
                            {#if modalidade?.tipo === 'expressa'}
                                <span class="selo-expresso">Expresso</span>
                            {/if}
                        </div>
                        <h4>{pedido.nomeCliente ?? 'Nome não informado'}</h4>
                        {#if modalidade?.servicos.length}
                            <p>{modalidade.servicos.join(', ')}</p>
                        {:else}
                            {#if modalidade?.tipo === 'pendente' && !erros[pedido.id]}
                                <p>O Bling ainda não informou a modalidade.</p>
                            {/if}
                        {/if}
                        {#if erros[pedido.id]}
                            <p role="alert">{erros[pedido.id]}</p>
                        {/if}
                    </li>
                {/each}
            </ul>
        {/if}
    {/each}
{/if}

<style lang="scss">
    $cor-texto-secundario: #71515d;
    $cor-borda: #b6808f;
    $cor-rose: #873b52;

    h2 {
        color: $cor-rose;
        font-size: 1.125rem;
    }

    ul {
        list-style: none;
        padding: 0;
        margin: 20px 0;
        display: flex;
        flex-direction: column;
        gap: 20px;
    }

    li {
        border: 1px solid $cor-borda;
        border-radius: 0.5rem;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        p, h4{
            margin: 0;
        }
        div {
            display: flex;
            justify-content: space-between;

            p {
                margin: 0;
                font-size: 0.875rem;
                color: $cor-texto-secundario;
            }
        }
    }

    // Destaque exclusivo dos expressos. Os outros cartões mantêm a cor original.
    .pedido-expresso {
        background-color: #f9e3eb;
        border-color: $cor-rose;
        border-inline-start-width: 4px;
    }

    .pedido-resumo {
        flex-wrap: wrap;
        align-items: center;
    }

    // O texto do selo também identifica o pedido sem depender só da cor.
    .selo-expresso {
        background-color: $cor-rose;
        color: #fffdf9;
        border-radius: 999px;
        padding: 0.2rem 0.55rem;
        font-size: 0.75rem;
        font-weight: 600;
    }

    // A tela de espera usa a mesma paleta rosê e off-white dos cartões.
    .carregamento {
        display: grid;
        justify-items: center;
        gap: 0.75rem;
        padding: clamp(2rem, 7vw, 5rem) 1rem;
        text-align: center;
        color: $cor-texto-secundario;
        background: #fffdf9;
        border-radius: 0.75rem;

        img { border-radius: 1rem; }
        h2, p { margin: 0; }
        progress {
            width: min(100%, 18rem);
            accent-color: $cor-rose;
        }
    }

    // Os dois seletores ficam lado a lado e quebram linha em telas menores.
    .controles-pedidos {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin: 1rem 0;

        label {
            display: grid;
            gap: 0.25rem;
            color: $cor-texto-secundario;
        }

        select {
            min-width: 0;
            max-width: 100%;
            padding: 0.4rem 0.6rem;
            border: 1px solid $cor-borda;
            border-radius: 0.375rem;
            background: #fffdf9;
            color: $cor-rose;
            font: inherit;
        }

        select:focus-visible {
            outline: 2px solid $cor-rose;
            outline-offset: 2px;
        }
    }

    button {
        align-self: flex-start;
        color: $cor-rose;
        border: 1px solid $cor-borda;
        border-radius: 0.375rem;
        background: #f9ebee;
        padding: 0.35rem 0.6rem;
        font: inherit;
    }

</style>
