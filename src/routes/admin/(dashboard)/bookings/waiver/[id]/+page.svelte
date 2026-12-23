<script lang="ts">
	import { formatDate, formatTimestamp } from "$lib/utils/format";

	let { data } = $props();

	const signature = $derived(data.signature);
	const title = $derived(signature.document === "rental_agreement" ? "Rental Agreement" : "Liability Waiver");
	// The stored text is the heading line, a blank line, the opening sentence, a blank line, then one "[x] n. …" line per clause
	const lines = $derived(signature.document_text.split("\n").filter(Boolean));
	const clauses = $derived(lines.filter((line) => line.startsWith("[x] ")).map((line) => line.slice(4)));
	const intro = $derived(lines.slice(1).find((line) => !line.startsWith("[x] ")) ?? "");
</script>

<svelte:head>
	<title>{signature.signer_name} · {title} | Ophir Admin</title>
</svelte:head>

<a class="back text-link no-print" href={data.booking.href}
	><span class="material-icons" aria-hidden="true">arrow_back</span><span>{data.booking.label}</span></a
>

<article class="card">
	<header>
		<p class="company">Ophir Mobile Saunas</p>
		<h1>{title}</h1>
		<p class="hint">Signed online · version {signature.document_version}</p>
	</header>

	<p>{intro}</p>

	<ol>
		{#each clauses as clause, i (i)}
			<li><span class="material-icons" aria-hidden="true">check_box</span><span>{clause.replace(/^\d+\.\s*/, "")}</span></li>
		{/each}
	</ol>
	<p class="hint">Each statement was ticked by the signer, in place of initials.</p>

	<dl class="details">
		<div>
			<dt>Signed by</dt>
			<dd>{signature.signer_name} (typed name, with consent to sign electronically)</dd>
		</div>
		<div>
			<dt>Signed</dt>
			<dd>{formatTimestamp(signature.signed_at)}</dd>
		</div>
		{#if signature.date_of_birth}
			<div>
				<dt>Date of birth</dt>
				<dd>{formatDate(signature.date_of_birth, { long: true, year: true })}</dd>
			</div>
		{/if}
		{#if signature.delivery_location}
			<div>
				<dt>Delivery location</dt>
				<dd class="pre">{signature.delivery_location}</dd>
			</div>
		{/if}
		<div>
			<dt>IP address</dt>
			<dd>{signature.ip_address || "Not recorded"}</dd>
		</div>
		<div>
			<dt>Device</dt>
			<dd class="device">{signature.user_agent || "Not recorded"}</dd>
		</div>
		<div>
			<dt>Reference</dt>
			<dd>{signature.id}</dd>
		</div>
	</dl>

	<div class="no-print">
		<button type="button" class="btn solid" onclick={() => window.print()}
			><span class="material-icons" aria-hidden="true">print</span><span>Print or save as PDF</span></button
		>
	</div>
</article>

<style>
	article {
		max-width: 760px;
	}

	p.company {
		font-weight: 600;
		color: var(--color-primary);
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-s);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: var(--spacing-s);
		line-height: 1.5;
	}

	li span.material-icons {
		color: var(--color-primary);
	}

	dd.device {
		font-size: var(--font-body-s);
		overflow-wrap: anywhere;
	}

	@media print {
		:global(.shell > header),
		:global(a.skip),
		.no-print {
			display: none !important;
		}

		article {
			box-shadow: none;
			max-width: none;
			padding: 0;
		}
	}
</style>
