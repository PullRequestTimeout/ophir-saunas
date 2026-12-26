import { sandboxEnabled } from "$lib/server/sandbox/enabled";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => {
	return { admin: locals.admin, sandbox: sandboxEnabled() };
};
