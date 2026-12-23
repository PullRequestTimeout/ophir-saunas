// Signed rental agreements and liability waivers (table waiver_signatures, append-only). A rental needs one signature
// from the renter; a drop-in needs one per person in the party, all signed through the booking's shared link.

import { db, must } from "$lib/server/supabase";
import type { AgreementKind } from "$lib/data/agreements";

export type WaiverBookingType = "rental" | "drop-in";

export interface WaiverSignature {
	id: string;
	rental_id: string | null;
	drop_in_booking_id: string | null;
	document: AgreementKind;
	document_version: string;
	document_text: string;
	signer_name: string;
	date_of_birth: string | null;
	delivery_location: string | null;
	ip_address: string;
	user_agent: string;
	signed_at: string;
}

export interface WaiverStatus {
	signed: number;
	required: number;
}

export const waiverColumn = (type: WaiverBookingType) => (type === "rental" ? "rental_id" : "drop_in_booking_id");

/** How many signatures a booking needs: the renter, or everyone in the drop-in party */
export const requiredSignatures = (type: WaiverBookingType, booking: { id: string; party_size?: number }) =>
	type === "rental" ? 1 : Math.max(1, booking.party_size ?? 1);

export const waiverComplete = (status: WaiverStatus) => status.signed >= status.required;

/** Signatures for one booking, oldest first. Leaves out the stored document text, which only the signed-copy page needs. */
export async function listSignatures(type: WaiverBookingType, bookingId: string) {
	return db()
		.from("waiver_signatures")
		.select("id, signer_name, date_of_birth, delivery_location, signed_at")
		.eq(waiverColumn(type), bookingId)
		.order("signed_at")
		.returns<Pick<WaiverSignature, "id" | "signer_name" | "date_of_birth" | "delivery_location" | "signed_at">[]>()
		.then(must);
}

export async function waiverStatus(type: WaiverBookingType, booking: { id: string; party_size?: number }): Promise<WaiverStatus> {
	const { count, error } = await db().from("waiver_signatures").select("id", { count: "exact", head: true }).eq(waiverColumn(type), booking.id);
	if (error) throw error;
	return { signed: count ?? 0, required: requiredSignatures(type, booking) };
}

/** What the admin booking pages show in their waiver card */
export async function adminWaiver(type: WaiverBookingType, booking: { id: string; party_size?: number; manage_token: string }, origin: string) {
	return {
		signatures: await listSignatures(type, booking.id),
		required: requiredSignatures(type, booking),
		signUrl: `${origin}/sign/${booking.manage_token}`
	};
}

export async function getSignature(id: string) {
	const { data, error } = await db().from("waiver_signatures").select("*").eq("id", id).maybeSingle<WaiverSignature>();
	if (error) throw error;
	return data;
}

export async function createSignature(signature: Omit<WaiverSignature, "id" | "signed_at">) {
	return db().from("waiver_signatures").insert(signature).select("id").single<{ id: string }>();
}
