// Signing page for a booking's rental agreement (renter) or liability waiver (each person in a drop-in party). The
// token is the booking's manage_token, sent in the booking emails and shown on the booking modal's success step.

import { error, fail } from "@sveltejs/kit";
import { z } from "zod";
import { agreementSnapshot, LIABILITY_WAIVER, RENTAL_AGREEMENT } from "$lib/data/agreements";
import { getBookingByToken } from "$lib/server/bookings";
import { checkbox, parseForm, type FieldErrors } from "$lib/server/forms";
import { rateLimited } from "$lib/server/rateLimit";
import { createSignature, listSignatures, requiredSignatures } from "$lib/server/waivers";
import { dropInSlotLabels } from "$lib/types/booking";
import { localToday } from "$lib/utils/format";
import type { Actions, PageServerLoad } from "./$types";

const NOT_FOUND = "This signing link isn't valid. Check the link in your booking email, or contact us.";

async function findBooking(token: string) {
	const found = await getBookingByToken(token);
	if (!found) error(404, NOT_FOUND);
	return found;
}

export const load: PageServerLoad = async ({ params }) => {
	const { type, booking } = await findBooking(params.token);
	const signatures = await listSignatures(type, booking.id);

	// Only what the page shows: no email, phone or dates of birth, since anyone the customer shares the link with sees it
	return {
		status: booking.status,
		required: requiredSignatures(type, booking),
		signatures: signatures.map((s) => ({ name: s.signer_name, signed_at: s.signed_at })),
		rental:
			type === "rental"
				? {
						customer_name: booking.customer_name,
						package_name: booking.package_name,
						delivery_date: booking.delivery_date,
						delivery_time: booking.delivery_time,
						pickup_date: booking.pickup_date,
						pickup_time: booking.pickup_time,
						address: booking.address
					}
				: null,
		dropIn:
			type === "drop-in"
				? { date: booking.day.date, time: dropInSlotLabels[booking.slot], location: booking.day.location, party_size: booking.party_size }
				: null
	};
};

const past = (value: string) => value < localToday() && value > "1900-01-01";

const signatureFields = {
	name: z.string().trim().min(2, "Type your full name to sign").max(100),
	consent: checkbox.refine((value) => value, "Tick this box to sign electronically")
};

const rentalSignature = z.object({
	...signatureFields,
	date_of_birth: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
		.refine(past, "Enter your date of birth"),
	delivery_location: z.string().trim().min(5, "Enter the delivery address").max(300)
});

const dropInSignature = z.object(signatureFields);

/** Every failed signing has the same shape, so the page can show it without narrowing */
const failure = (status: number, message: string, errors: FieldErrors = {}, missing: number[] = []) =>
	fail(status, { message, errors, missing, signed: null as string | null });

export const actions: Actions = {
	sign: async ({ request, params, getClientAddress }) => {
		const ip = getClientAddress();
		if (rateLimited(`sign:${ip}`, 20)) return failure(429, "Too many attempts. Please wait a few minutes and try again.");

		const { type, booking } = await findBooking(params.token);
		if (booking.status === "declined" || booking.status === "cancelled") {
			return failure(409, "This booking is no longer active, so there's nothing to sign.");
		}

		const agreement = type === "rental" ? RENTAL_AGREEMENT : LIABILITY_WAIVER;
		const form = await request.formData();
		// Rentals also record the renter's date of birth and delivery location, as on the paper form
		const parsed = type === "rental" ? parseForm(rentalSignature, form, ["clause"]) : parseForm(dropInSignature, form, ["clause"]);
		const errors: FieldErrors = { ...parsed.errors };
		// Every clause must be ticked, in place of the paper form's initials
		const ticked = new Set(form.getAll("clause").map(Number));
		const missing = agreement.clauses.map((_, i) => i).filter((i) => !ticked.has(i));
		if (missing.length) errors.clause = [`Tick every statement to agree to it (${missing.length} left).`];
		if (!parsed.data || missing.length) return failure(400, "Please fix the highlighted fields.", errors, missing);
		const data: { name: string; date_of_birth?: string; delivery_location?: string } = parsed.data;

		const existing = await listSignatures(type, booking.id);
		if (existing.length >= requiredSignatures(type, booking)) {
			return failure(
				409,
				type === "rental" ? "This rental agreement has already been signed." : "Everyone in this booking has already signed the waiver."
			);
		}

		const { error: dbError } = await createSignature({
			rental_id: type === "rental" ? booking.id : null,
			drop_in_booking_id: type === "drop-in" ? booking.id : null,
			document: agreement.kind,
			document_version: agreement.version,
			document_text: agreementSnapshot(agreement, data.name),
			signer_name: data.name,
			date_of_birth: data.date_of_birth ?? null,
			delivery_location: data.delivery_location ?? null,
			ip_address: ip,
			user_agent: (request.headers.get("user-agent") ?? "").slice(0, 500)
		});

		if (dbError) {
			// Two people signing the same rental at once: the unique index lets only one through
			if (dbError.code === "23505") return failure(409, "This rental agreement has already been signed.");
			console.error("Saving a signature failed", dbError);
			return failure(500, "Something went wrong saving your signature. Please try again or contact us.");
		}

		return { message: null as string | null, errors: {} as FieldErrors, missing: [] as number[], signed: data.name };
	}
};
