<!-- Body of the public error pages (routes/+error.svelte and routes/(site)/+error.svelte). Picks the wording from page.status. -->

<script lang="ts">
	import { page } from "$app/state";
	import PrimaryButton from "$lib/components/PrimaryButton.svelte";

	// SvelteKit's own messages for unmatched routes and unexpected errors; anything else came from error(status, message) and is safe to show.
	const GENERIC_MESSAGES = ["Not Found", "Internal Error"];

	const status = $derived(page.status);
	const notFound = $derived(status === 404 || status === 410);
	const serverError = $derived(status >= 500);
	// Unmatched /admin/* URLs land on the root error page; only a signed-in admin gets that far (hooks.server.ts redirects everyone else).
	const inAdmin = $derived(page.url.pathname === "/admin" || page.url.pathname.startsWith("/admin/"));

	const heading = $derived(
		notFound
			? "Page not found"
			: status === 401 || status === 403
				? "You don't have access to this page"
				: serverError
					? "Something went wrong"
					: "Something isn't right"
	);

	const intro = $derived(
		notFound
			? "We couldn't find the page you were looking for. It may have moved, or the link may be mistyped."
			: serverError
				? "We hit a problem on our end. Please try again in a moment. If it keeps happening, let us know and we'll sort it out."
				: "We couldn't complete that request."
	);

	const detail = $derived(page.error?.message && !GENERIC_MESSAGES.includes(page.error.message) ? page.error.message : null);
	const errorId = $derived(page.error?.errorId ?? null);
</script>

<svelte:head>
	<title>{heading} | Ophir Mobile Saunas</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="error">
	<p class="status decorative-heading" aria-hidden="true">{status}</p>
	<h1>{heading}</h1>
	<p>{intro}</p>
	{#if detail}
		<p class="detail">{detail}</p>
	{/if}

	<div class="actions">
		{#if inAdmin}
			<PrimaryButton href="/admin" text="Back to dashboard" />
		{:else}
			<PrimaryButton href="/" text="Back to home" />
		{/if}
		{#if serverError}
			<PrimaryButton text="Try again" primary={false} onAction={() => location.reload()} />
		{:else if !inAdmin}
			<PrimaryButton href="/contact" text="Contact us" primary={false} />
		{/if}
	</div>

	{#if errorId}
		<p class="reference">
			If you contact us, mention reference <code>{errorId}</code> so we can find what went wrong.
		</p>
	{/if}
</section>

<style>
	section.error {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-m);
		min-height: 70vh;
		/* The nav hangs over the top of the page, so the top padding clears it as well */
		padding-top: calc(6rem + var(--padding-block) * 2);
		padding-bottom: calc(var(--padding-block) * 2);
		text-align: center;
		background-color: var(--color-background-tan);
		color: var(--color-primary);
	}

	p.status {
		font-size: calc(var(--font-heading-l) * 2.5);
		color: var(--color-secondary);
		line-height: 0.9;
	}

	h1 {
		font-family: var(--font-heading);
		font-size: var(--font-heading-l);
		line-height: 1.1;
	}

	p {
		max-width: 60ch;
		font-size: var(--font-body-m);
		line-height: 1.4;
		color: var(--color-grey);
	}

	p.detail {
		font-weight: 600;
		color: var(--color-primary);
	}

	div.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		/* The outlined button is taller (its border is padding), so stretching would leave the filled one's text off-centre */
		align-items: center;
		gap: var(--spacing-m);
		margin-top: var(--spacing-s);
	}

	p.reference {
		margin-top: var(--spacing-m);
		font-size: var(--font-body-s);
	}

	code {
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		user-select: all;
	}
</style>
