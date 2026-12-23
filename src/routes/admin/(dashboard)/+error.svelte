<!-- Errors on admin pages (failed loads, missing bookings) render inside the dashboard shell, so the sidebar stays usable. -->
<script lang="ts">
	import { page } from "$app/state";

	const GENERIC_MESSAGES = ["Not Found", "Internal Error"];

	const status = $derived(page.status);
	const heading = $derived(status === 404 ? "Not found" : status >= 500 ? "Something went wrong" : "Couldn't open this page");
	const detail = $derived(page.error?.message && !GENERIC_MESSAGES.includes(page.error.message) ? page.error.message : null);
	const errorId = $derived(page.error?.errorId ?? null);
</script>

<svelte:head>
	<title>{heading} | Ophir Admin</title>
</svelte:head>

<h1>{heading}</h1>

<section class="card">
	{#if detail}
		<p><strong>{detail}</strong></p>
	{/if}
	{#if status === 404}
		<p>This page or record doesn't exist. It may have been removed, or the link may be wrong.</p>
	{:else if status >= 500}
		<p>Try again in a moment. If it keeps happening, the database or a connected service may be down.</p>
	{/if}
	{#if errorId}
		<p class="hint">Error reference: <code>{errorId}</code> (search for it in the Netlify function logs).</p>
	{/if}
	<div class="actions">
		<a class="btn solid" href="/admin"><span class="material-icons" aria-hidden="true">dashboard</span><span>Back to overview</span></a>
		{#if status >= 500}
			<button class="btn" type="button" onclick={() => location.reload()}
				><span class="material-icons" aria-hidden="true">refresh</span><span>Try again</span></button
			>
		{/if}
	</div>
</section>

<style>
	div.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-s);
	}

	code {
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		user-select: all;
	}
</style>
