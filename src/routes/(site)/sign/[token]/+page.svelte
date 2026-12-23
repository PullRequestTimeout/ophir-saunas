<script lang="ts">
	import { enhance } from "$app/forms";
	import { page } from "$app/state";
	import PrimaryButton from "$lib/components/PrimaryButton.svelte";
	import { LIABILITY_WAIVER, RENTAL_AGREEMENT, SAUNA_USE_INFO } from "$lib/data/agreements";
	import { formatDate, formatTime, formatTimestamp, localToday } from "$lib/utils/format";
	import "$lib/components/booking/booking.css";

	let { data, form } = $props();

	const rental = $derived(!!data.rental);
	const agreement = $derived(rental ? RENTAL_AGREEMENT : LIABILITY_WAIVER);
	const closed = $derived(data.status === "declined" || data.status === "cancelled");
	const signedCount = $derived(data.signatures.length);
	const complete = $derived(signedCount >= data.required);
	const errors = $derived(form?.errors ?? {});
	const missing = $derived(new Set(form?.missing ?? []));
	const justSigned = $derived(form?.signed ?? null);

	// Rentals are signed by the person who booked, so start with their name; drop-in guests type their own.
	const startingName = $derived(data.rental?.customer_name ?? "");
	// Writable derived: follows typing, and resets to startingName whenever the page data reloads
	let name = $derived(startingName);

	let submitting = $state(false);
	let copied = $state(false);

	async function share() {
		const url = page.url.href;
		const title = "Sign the Ophir Mobile Saunas waiver";
		if (navigator.share) {
			try {
				await navigator.share({ title, text: "Please sign the waiver for our sauna session.", url });
				return;
			} catch (err) {
				// Cancelling the share sheet isn't an error worth falling back from
				if (err instanceof DOMException && err.name === "AbortError") return;
			}
		}
		await navigator.clipboard.writeText(url);
		copied = true;
		setTimeout(() => (copied = false), 4000);
	}

	const fieldError = (field: string) => (errors as Record<string, string[] | undefined>)[field]?.[0];
</script>

<svelte:head>
	<title>{agreement.title} | Ophir Mobile Saunas</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<section class="content booking">
	<h1>{agreement.title}</h1>

	<div class="summary">
		{#if data.rental}
			<p><strong>{data.rental.package_name}</strong></p>
			<p>Drop-off: {formatDate(data.rental.delivery_date, { long: true })}, {formatTime(data.rental.delivery_time)}</p>
			<p>Pickup: {formatDate(data.rental.pickup_date, { long: true })}, around {formatTime(data.rental.pickup_time)}</p>
		{:else if data.dropIn}
			<p><strong>Drop-in session</strong></p>
			<p>{formatDate(data.dropIn.date, { long: true })}, {data.dropIn.time}</p>
			<p>{data.dropIn.location}</p>
		{/if}
	</div>

	{#if justSigned}
		<div class="notice" role="status">
			<span class="material-icons" aria-hidden="true">check_circle</span>
			<p>Thanks, {justSigned.split(" ")[0]}. Your {rental ? "rental agreement" : "waiver"} is signed.</p>
		</div>
	{/if}

	{#if !rental && data.required > 1}
		<div class="group">
			<p class="label">{signedCount} of {data.required} people have signed</p>
			{#if signedCount}
				<ul>
					{#each data.signatures as signature, i (i)}
						<li><span class="material-icons" aria-hidden="true">check</span>{signature.name}</li>
					{/each}
				</ul>
			{/if}
			{#if !complete && !closed}
				<p>Everyone in your group needs to sign before the session. Share this page so each person can sign on their own phone.</p>
				<div class="share">
					<PrimaryButton text="Share this link" primary={false} onAction={share} />
					<p class="hint" role="status">{copied ? "Link copied. Paste it into a message to your group." : ""}</p>
				</div>
			{/if}
		</div>
	{/if}

	{#if closed}
		<p class="error">This booking was {data.status}, so there's nothing to sign. Questions? Contact us any time.</p>
	{:else if complete}
		{#if rental}
			<p>
				Signed by <strong>{data.signatures[0].name}</strong> on {formatTimestamp(data.signatures[0].signed_at)}. You're all set; there's nothing else
				to do before drop-off.
			</p>

			<div class="use-info">
				<h2>{SAUNA_USE_INFO.title}</h2>
				{#each SAUNA_USE_INFO.paragraphs as paragraph, i (i)}
					<p>{paragraph}</p>
				{/each}
				<p>
					Reach out to {SAUNA_USE_INFO.contact.name} with any questions or concerns:
					<a href="tel:{SAUNA_USE_INFO.contact.phone.replace(/\D/g, '')}">{SAUNA_USE_INFO.contact.phone}</a>
				</p>
				<p>Enjoy.</p>
			</div>
		{:else}
			<p>Everyone in this booking has signed the waiver. See you at the sauna!</p>
		{/if}
	{:else}
		<form
			method="POST"
			action="?/sign"
			novalidate
			onreset={() => (name = startingName)}
			use:enhance={({ cancel }) => {
				// The button is only aria-disabled while sending, so a second tap would otherwise sign a drop-in guest twice
				if (submitting) return cancel();
				submitting = true;
				return async ({ result, update }) => {
					await update();
					submitting = false;
					// The form is replaced by the signed state (or the next person's form), so start them at the thank-you note
					if (result.type === "success") window.scrollTo({ top: 0 });
				};
			}}
		>
			{#if !rental && signedCount > 0}
				<h2>Next person</h2>
			{/if}

			<p class="intro">{agreement.intro(name.trim() || "__________")}</p>

			<fieldset aria-describedby={fieldError("clause") ? "clause-error" : undefined}>
				<legend>Tick each statement to show you've read and agree to it</legend>
				<ol class="clauses">
					{#each agreement.clauses as clause, i (i)}
						<li>
							<label class="choice" class:unticked={missing.has(i)}>
								<input type="checkbox" name="clause" value={i} />
								<span class="choice-body">{clause}</span>
							</label>
						</li>
					{/each}
				</ol>
				{#if fieldError("clause")}<small id="clause-error" class="field-error">{fieldError("clause")}</small>{/if}
			</fieldset>

			<fieldset>
				<legend>Your signature</legend>

				<div class="field">
					<label for="sign-name">Full name</label>
					<input
						id="sign-name"
						name="name"
						type="text"
						autocomplete="name"
						maxlength="100"
						value={name}
						oninput={(event) => (name = event.currentTarget.value)}
						aria-describedby={fieldError("name") ? "sign-name-error" : undefined}
						aria-invalid={fieldError("name") ? true : undefined}
					/>
					{#if fieldError("name")}<small id="sign-name-error" class="field-error">{fieldError("name")}</small>{/if}
				</div>

				{#if data.rental}
					<div class="field">
						<label for="sign-dob">Date of birth</label>
						<input
							id="sign-dob"
							name="date_of_birth"
							type="date"
							autocomplete="bday"
							max={localToday()}
							aria-describedby={fieldError("date_of_birth") ? "sign-dob-error" : undefined}
							aria-invalid={fieldError("date_of_birth") ? true : undefined}
						/>
						{#if fieldError("date_of_birth")}<small id="sign-dob-error" class="field-error">{fieldError("date_of_birth")}</small>{/if}
					</div>

					<div class="field">
						<label for="sign-location">Delivery location</label>
						<textarea
							id="sign-location"
							name="delivery_location"
							maxlength="300"
							aria-describedby={fieldError("delivery_location") ? "sign-location-error" : undefined}
							aria-invalid={fieldError("delivery_location") ? true : undefined}>{data.rental.address}</textarea
						>
						{#if fieldError("delivery_location")}<small id="sign-location-error" class="field-error">{fieldError("delivery_location")}</small>{/if}
					</div>
				{/if}

				<p class="hint">Date: {formatDate(localToday(), { long: true, year: true })}</p>

				<label class="choice">
					<input type="checkbox" name="consent" aria-describedby={fieldError("consent") ? "sign-consent-error" : undefined} />
					<span class="choice-body">I agree that typing my name above is my electronic signature on this {agreement.title.toLowerCase()}.</span>
				</label>
				{#if fieldError("consent")}<small id="sign-consent-error" class="field-error">{fieldError("consent")}</small>{/if}
			</fieldset>

			{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
			<PrimaryButton type="submit" text={submitting ? "Signing…" : `Sign the ${rental ? "agreement" : "waiver"}`} disabled={submitting} />
		</form>
	{/if}
</section>

<style>
	section.content {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-l);
		max-width: 760px;
		/* Clears the nav, which hangs over the top of the page */
		margin: 4.5rem auto 0;
	}

	h1 {
		color: var(--color-primary);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-l);
	}

	h2 {
		color: var(--color-primary);
	}

	p.intro {
		font-weight: 600;
		color: var(--color-primary);
	}

	ol.clauses {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-s);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	label.unticked {
		border-color: var(--color-danger);
	}

	div.notice {
		display: flex;
		align-items: center;
		gap: var(--spacing-s);
		color: var(--color-primary);
		font-weight: 600;
	}

	div.notice span.material-icons {
		font-size: 32px;
	}

	div.group {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-s);
	}

	div.group ul {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	div.group li {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
	}

	div.share {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-s);
	}

	div.use-info {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-s);
		padding: var(--spacing-m);
		border-radius: 14px;
		background-color: var(--color-background-tan);
	}
</style>
