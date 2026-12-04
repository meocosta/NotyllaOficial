<script lang="ts">
	import type { PageProps } from "./$types";
	import Pedidos from "./Pedidos.svelte";
	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Notylla</title>
	<meta name="description" content="Notylla" />
	<link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&display=swap" rel="stylesheet" />
</svelte:head>

<section id="app">
	<div>
		<h1>Notylla</h1>
        <a href="/alertas">Abrir alertas de entrega</a>
		<form method="GET" class="filtro-periodo">
			<label>
				Data inicial
				<input
					type="date"
					name="dataInicial"
					value={data.filtro.dataInicial}
					required
				/>
			</label>
			<label>
				Data final
				<input
					type="date"
					name="dataFinal"
					value={data.filtro.dataFinal}
					required
				/>
			</label>
			<button type="submit">Filtrar pedidos</button>
		</form>

		{#if data.erro}
			<p role="alert">{data.erro}</p>
		{:else if data.pedidos}
			<Pedidos pedidos={data.pedidos} />
		{/if}
	</div>
</section>

<style lang="scss">
	$cor-fundo: #fbf7f2;
	$cor-superficie: #fffdf9;
	$cor-texto: #3d2931;
	$cor-texto-secundario: #71515d;
	$cor-borda: #b6808f;
	$cor-rose-claro: #f9ebee;
	$cor-rose: #873b52;
	$cor-rose-hover: #713046;

	h1 {
		color: $cor-rose;
	}

	.filtro-periodo {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.75rem;
		margin-block: 1rem;
	}

	.filtro-periodo label {
		display: grid;
		gap: 0.25rem;
		color: $cor-texto-secundario;
	}

	.filtro-periodo input {
		background-color: $cor-rose-claro;
		color: $cor-texto;
		border: 1px solid $cor-borda;
	}

	.filtro-periodo button {
		background-color: $cor-rose;
		color: $cor-superficie;
		border: 1px solid $cor-rose;
	}

	.filtro-periodo button:hover {
		background-color: $cor-rose-hover;
		border-color: $cor-rose-hover;
	}

	.filtro-periodo :is(input, button):focus-visible {
		outline: 2px solid $cor-rose;
		outline-offset: 2px;
	}

	#app {
		display: flex;
		flex-direction: column;
		padding: 2vw;
		font-family: 'DM Mono', monospace;
		background-color: $cor-fundo;
		color: $cor-texto;
	}

	#app > div {
		padding: 2vw;
		border: 1px solid $cor-borda;
		border-radius: 0.5rem;
		background-color: $cor-superficie;
	}
</style>
