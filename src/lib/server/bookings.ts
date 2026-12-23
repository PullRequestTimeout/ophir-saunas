// Loading bookings and emailing about them, shared by the public booking endpoints, the admin and the reminders job.

import { z } from "zod";
import { db } from "$lib/server/supabase";
import { sendEmail } from "$lib/server/email/send";
import {
	dropInCustomerEmail,
	dropInOwnerEmail,
	rentalCustomerEmail,
	rentalOwnerEmail,
	type CustomerEmailKind,
	type DropInWithDay,
	type SigningStatus
} from "$lib/server/email/templates";
import { waiverStatus } from "$lib/server/waivers";
import type { Rental } from "$lib/types/booking";

export type { DropInWithDay };
export type BookingType = "rental" | "drop-in";

/** Drop-in bookings with their day, as `day` */
export const DROP_IN_SELECT = "*, day:drop_in_days(date, location, notes)";

export async function getRental(id: string) {
	const { data, error } = await db().from("rentals").select("*").eq("id", id).maybeSingle<Rental>();
	if (error) throw error;
	return data;
}

export async function getDropIn(id: string) {
	const { data, error } = await db().from("drop_in_bookings").select(DROP_IN_SELECT).eq("id", id).maybeSingle<DropInWithDay>();
	if (error) throw error;
	return data;
}

/** The booking a signing link (its manage_token) belongs to, or null */
export async function getBookingByToken(
	token: string
): Promise<{ type: "rental"; booking: Rental } | { type: "drop-in"; booking: DropInWithDay } | null> {
	if (!z.uuid().safeParse(token).success) return null;
	const rental = await db().from("rentals").select("*").eq("manage_token", token).maybeSingle<Rental>();
	if (rental.error) throw rental.error;
	if (rental.data) return { type: "rental", booking: rental.data };
	const dropIn = await db().from("drop_in_bookings").select(DROP_IN_SELECT).eq("manage_token", token).maybeSingle<DropInWithDay>();
	if (dropIn.error) throw dropIn.error;
	return dropIn.data ? { type: "drop-in", booking: dropIn.data } : null;
}

async function ownerEmail() {
	const { data } = await db().from("settings").select("owner_email").single<{ owner_email: string }>();
	return data?.owner_email ?? "";
}

/** Signing progress for the email's "Sign" button; a lookup failure just leaves the button out, never the email */
async function signing(type: BookingType, booking: { id: string; party_size?: number }): Promise<SigningStatus | undefined> {
	try {
		return await waiverStatus(type, booking);
	} catch (err) {
		console.error("Loading waiver status failed", err);
		return undefined;
	}
}

/** Emails the customer about their rental; resolves to whether it was sent */
export async function emailRentalCustomer(kind: CustomerEmailKind, rental: Rental) {
	return sendEmail(rental.customer_email, rentalCustomerEmail(kind, rental, await signing("rental", rental)), { replyTo: await ownerEmail() });
}

export async function emailDropInCustomer(kind: CustomerEmailKind, booking: DropInWithDay) {
	return sendEmail(booking.customer_email, dropInCustomerEmail(kind, booking, await signing("drop-in", booking)), { replyTo: await ownerEmail() });
}

/** The customer email that matches a booking's current status */
export function statusEmailKind(status: Rental["status"]): CustomerEmailKind {
	return status === "pending" ? "received" : status;
}

/** Tells the customer and the owner about a new website booking. Failures are logged, never thrown. */
export async function notifyNewRental(rental: Rental) {
	const owner = await ownerEmail();
	// A brand-new booking has no signatures yet
	const unsigned = { signed: 0, required: 1 };
	await Promise.allSettled([
		sendEmail(rental.customer_email, rentalCustomerEmail(statusEmailKind(rental.status), rental, unsigned), { replyTo: owner }),
		sendEmail(owner, rentalOwnerEmail(rental), { replyTo: rental.customer_email })
	]);
}

export async function notifyNewDropIn(booking: DropInWithDay) {
	const owner = await ownerEmail();
	const unsigned = { signed: 0, required: booking.party_size };
	await Promise.allSettled([
		sendEmail(booking.customer_email, dropInCustomerEmail(statusEmailKind(booking.status), booking, unsigned), { replyTo: owner }),
		sendEmail(owner, dropInOwnerEmail(booking), { replyTo: booking.customer_email })
	]);
}
