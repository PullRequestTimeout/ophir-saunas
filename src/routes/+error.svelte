<!-- Unmatched URLs (404s) render here with only the root layout, so this adds the public site's shell itself. Errors on
     public pages use (site)/+error.svelte and admin errors use admin/(dashboard)/+error.svelte instead. -->
<script lang="ts">
	import Nav from "$lib/components/Nav.svelte";
	import Footer from "$lib/components/Footer.svelte";
	import BookingModal from "$lib/components/BookingModal.svelte";
	import ErrorMessage from "$lib/components/ErrorMessage.svelte";
</script>

<div class="masthead">
	<Nav />
</div>
<ErrorMessage />
<Footer />
<BookingModal />

<style>
	/* Matches the (site) layout's masthead */
	div.masthead {
		display: flow-root;
		position: sticky;
		top: 0;
		z-index: 1000;
	}
</style>
