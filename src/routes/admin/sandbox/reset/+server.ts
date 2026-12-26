import { error, redirect } from "@sveltejs/kit";
import { sandboxEnabled } from "$lib/server/sandbox/enabled";
import type { RequestHandler } from "./$types";

// Like every /admin route, hooks.server.ts only lets signed-in admins reach this.
export const POST: RequestHandler = async () => {
	if (!sandboxEnabled()) error(404, "Not found");
	const { resetSandbox } = await import("$lib/server/sandbox");
	await resetSandbox();
	redirect(303, "/admin");
};
