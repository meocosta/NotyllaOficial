<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}

<style lang="scss">
	:global(body) {
		margin: 0;
		padding: 0;
		font-family: 'DM Mono', monospace;
		background-color: #eef0e5;
	}
</style>
