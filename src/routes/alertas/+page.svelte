<script lang="ts">
    import { onDestroy } from 'svelte';

    type Alerta = { id: string; hora: number };
    const chaveHistorico = 'notylla-alertas-v1-vistos';
    let chave = $state('');
    let ativo = $state(false);
    let status = $state('Alertas desativados.');
    let alertas = $state<Alerta[]>([]);
    let controle: AbortController | undefined;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    let audio: AudioContext | undefined;
    let vistos = new Set<string>();

    function parar() {
        controle?.abort();
        controle = undefined;
        clearTimeout(temporizador);
        ativo = false;
        status = 'Alertas desativados.';
        void audio?.close().catch(() => {});
        audio = undefined;
    }
    onDestroy(parar);

    function tocarSino() {
        if (!audio || audio.state !== 'running') return;
        const oscilador = audio.createOscillator();
        const volume = audio.createGain();
        const agora = audio.currentTime;
        oscilador.frequency.setValueAtTime(880, agora);
        oscilador.frequency.setValueAtTime(1_175, agora + 0.16);
        volume.gain.setValueAtTime(0.11, agora);
        volume.gain.exponentialRampToValueAtTime(0.001, agora + 0.38);
        oscilador.connect(volume).connect(audio.destination);
        oscilador.start(agora);
        oscilador.stop(agora + 0.4);
    }

    async function ativar(evento: SubmitEvent) {
        evento.preventDefault();
        if (ativo || !chave.trim()) return;
        const senha = chave.trim();
        chave = ''; // A chave fica só na memória desta sessão e não entra no endereço.
        const sessao = new AbortController();
        controle = sessao;
        ativo = true;
        status = 'Conectando aos alertas...';
        alertas = [];

        try {
            const historico = JSON.parse(localStorage.getItem(chaveHistorico) ?? '[]');
            if (Array.isArray(historico)) vistos = new Set(historico.filter((id) => typeof id === 'string'));
        } catch { /* O controle em memória ainda funciona se o armazenamento estiver bloqueado. */ }
        try {
            audio = new AudioContext();
            void audio.resume().catch(() => {});
        } catch { /* O cartão dos alertas continua disponível sem áudio. */ }
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            void Notification.requestPermission().catch(() => {});
        }

        // A aba consulta o Notylla, não o Bling. Só inicia a próxima rodada depois da anterior.
        async function consultar() {
            if (sessao.signal.aborted) return;
            try {
                const resposta = await fetch('/api/alertas', {
                    method: 'POST',
                    headers: { 'X-Notylla-Key': senha },
                    signal: AbortSignal.any([sessao.signal, AbortSignal.timeout(30_000)])
                });
                const dados = await resposta.json();
                if (sessao.signal.aborted) return;
                if (resposta.status === 401 || resposta.status === 503) {
                    parar();
                    status = dados.erro ?? 'Não deu para ativar os alertas.';
                    return;
                }
                if (!resposta.ok) throw new Error('Falha na consulta.');
                status = dados.aviso ?? 'Alertas ativos. Aguardando pedidos expressos.';
                alertas = dados.alertas;

                // O mesmo pedido não toca de novo a cada rodada ou após atualizar a aba.
                try {
                    const historico = JSON.parse(localStorage.getItem(chaveHistorico) ?? '[]');
                    if (Array.isArray(historico)) for (const id of historico) if (typeof id === 'string') vistos.add(id);
                } catch { /* Mantém os IDs vistos nesta aba. */ }
                let novo = false;
                for (const alerta of alertas) {
                    if (vistos.has(alerta.id)) continue;
                    vistos.add(alerta.id);
                    novo = true;
                    try {
                        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                            new Notification('Notylla: novo pedido expresso', {
                                body: 'Confira o pedido no Bling.',
                                icon: '/notylla-sino-rose.svg',
                                tag: 'notylla-' + alerta.id
                            });
                        }
                    } catch { /* Pode não haver suporte para notificação do sistema. */ }
                }
                if (novo) {
                    tocarSino();
                    try { localStorage.setItem(chaveHistorico, JSON.stringify([...vistos].slice(-2_000))); } catch {}
                }
            } catch {
                if (!sessao.signal.aborted) status = 'Conexão interrompida. Tentando novamente em instantes.';
            }
            if (!sessao.signal.aborted) temporizador = setTimeout(consultar, 30_000);
        }
        void consultar();
    }
</script>

<svelte:head><title>Alertas de entrega | Notylla</title></svelte:head>

<main>
    <a href="/">Voltar ao Notylla</a>
    <h1>Alertas de entrega expressa</h1>
    <p>Ative o sino, permita as notificações no navegador e deixe esta aba aberta.</p>
    {#if ativo}
        <button type="button" onclick={parar}>Desativar alertas</button>
    {:else}
        <form onsubmit={ativar}>
            <label>Chave de alertas <input type="password" bind:value={chave} required autocomplete="off" /></label>
            <button type="submit">Ativar alertas</button>
        </form>
    {/if}
    <p role="status">{status}</p>
    {#if ativo && alertas.length}
        <h2>Pedidos expressos nas últimas 24 horas</h2>
        <ul>
            {#each alertas as alerta (alerta.id)}
                <li><strong>Pedido expresso</strong> · ID Bling {alerta.id} · {new Date(alerta.hora).toLocaleString('pt-BR')}</li>
            {/each}
        </ul>
    {/if}
</main>

<style>
    main { max-width: 42rem; margin: 2rem auto; padding: 1.25rem; background: #fffdf9; color: #3d2931; font-family: 'DM Mono', monospace; }
    h1, h2, a { color: #873b52; }
    form { display: flex; flex-wrap: wrap; align-items: end; gap: .75rem; }
    label { display: grid; gap: .3rem; }
    input, button { padding: .5rem .7rem; border: 1px solid #b6808f; border-radius: .375rem; font: inherit; }
    button { background: #873b52; color: #fffdf9; cursor: pointer; }
    li { background: #f9e3eb; border-radius: .375rem; padding: .65rem; margin: .4rem 0; }
</style>
