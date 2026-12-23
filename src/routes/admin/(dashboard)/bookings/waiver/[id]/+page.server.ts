import { error } from "@sveltejs/kit";
import { requireId } from "$lib/server/adminBookings";
import { getSignature } from "$lib/server/waivers";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
	const signature = await getSignature(requireId(params.id));
	if (!signature) error(404, "Signed copy not found.");
	const booking = signature.rental_id
		? { href: `/admin/bookings/rental/${signature.rental_id}`, label: "Back to the rental" }
		: { href: `/admin/bookings/drop-in/${signature.drop_in_booking_id}`, label: "Back to the drop-in booking" };
	return { signature, booking };
};
