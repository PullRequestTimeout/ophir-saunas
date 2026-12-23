<script lang="ts">
	import { formatTimestamp } from "$lib/utils/format";

	let {
		rental,
		signatures,
		required,
		signUrl
	}: {
		rental: boolean;
		signatures: { id: string; signer_name: string; signed_at: string }[];
		required: number;
		signUrl: string;
	} = $props();

	const title = $derived(rental ? "Rental agreement" : "Liability waivers");
	const complete = $derived(signatures.length >= required);
	const status = $derived(
		complete ? "Signed" : signatures.length === 0 || required === 1 ? "Not signed" : `${signatures.length} of ${required} signed`
	);

	let copied = $state(false);

	async function copyLink() {
		await navigator.clipboard.writeText(signUrl);
		copied = true;
		setTimeout(() => (copied = false), 4000);
	}
</script>

<section class="card" aria-labelledby="waiver-heading">
	<header class="card-header">
		<h2 id="waiver-heading">{title}</h2>
		<span class="badge {complete ? 'confirmed' : 'pending'}">{status}</span>
	</header>

	{#if signatures.length}
		<ul>
			{#each signatures as signature (signature.id)}
				<li>
					<span>{signature.signer_name}, signed {formatTimestamp(signature.signed_at)}</span>
					<a class="text-link" href="/admin/bookings/waiver/{signature.id}">View signed copy</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if !complete}
		<p class="hint">
			{rental
				? "The customer can sign from the booking emails or the signing link."
				: "Everyone in the group signs through the same link, which the customer can share."}
		</p>
		<div class="copy">
			<button type="button" class="btn" onclick={copyLink}>Copy signing link</button>
			<span class="hint" role="status">{copied ? "Link copied." : ""}</span>
		</div>
	{/if}
</section>

<style>
	header.card-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-s);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-s);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	div.copy {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-s);
	}
</style>
