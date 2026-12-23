<script lang="ts">
	import PrimaryButton from "$lib/components/PrimaryButton.svelte";
	import { closeBookingModal } from "$lib/utils/globalStates.svelte";
	import { formatCents } from "$lib/utils/format";
	import type { BookingFlow } from "./flow.svelte";

	let { flow }: { flow: BookingFlow } = $props();

	const confirmed = $derived(flow.result?.status === "confirmed");
	const rental = $derived(flow.service === "rental");
	const group = $derived(flow.service === "drop-in" && flow.partySize > 1);
</script>

<div class="step success">
	<span class="material-icons" aria-hidden="true">{confirmed ? "check_circle" : "schedule"}</span>
	{#if confirmed}
		<p>You're booked! We've sent the details to <strong>{flow.contact.email}</strong>.</p>
	{:else}
		<p>
			Thanks, {flow.contact.name.split(" ")[0]}. We've received your request and will email <strong>{flow.contact.email}</strong> once it's confirmed.
		</p>
	{/if}

	{#if flow.result?.signUrl}
		<div class="sign">
			<p class="label">One last step: sign the {rental ? "rental agreement" : "liability waiver"}</p>
			<p>
				It takes about a minute. You can also do it later from your email.
				{#if group}Everyone in your group needs to sign, so share the link once you've signed.{/if}
			</p>
			<PrimaryButton href={flow.result.signUrl} text={rental ? "Sign the rental agreement" : "Sign the waiver"} onAction={closeBookingModal} />
		</div>
	{/if}

	<p>Don't see our email in a few minutes? Check your junk or spam folder.</p>
	{#if flow.result}
		<p>Estimated total: <strong>{formatCents(flow.result.total_cents)}</strong>. Nothing has been charged.</p>
	{/if}
	<p>Questions? Reply to the email or contact us any time.</p>
</div>

<style>
	div.success {
		align-items: center;
		text-align: center;
	}

	div.success > span.material-icons {
		font-size: 64px;
	}

	div.sign {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--spacing-s);
		width: 100%;
		padding: var(--spacing-m);
		border-radius: 14px;
		background-color: var(--color-background-green);
	}

	div.sign p {
		color: var(--color-primary);
	}

	div.sign p.label {
		margin-bottom: 0;
	}
</style>
