import { createServerClient } from "@supabase/ssr";
import { redirect, type Handle, type HandleServerError } from "@sveltejs/kit";
import { env as publicEnv } from "$env/dynamic/public";
import { env } from "$env/dynamic/private";
import { sandboxEnabled } from "$lib/server/sandbox/enabled";

const adminEmails = () =>
	(env.ADMIN_EMAILS ?? "")
		.split(",")
		.map((email) => email.trim().toLowerCase())
		.filter(Boolean);

export const handle: Handle = async ({ event, resolve }) => {
	const isAdminRoute = event.url.pathname === "/admin" || event.url.pathname.startsWith("/admin/");

	// Only admin routes need a session-aware client; public pages and booking endpoints use the server client in $lib/server/supabase.
	if (isAdminRoute) {
		event.locals.supabase = sandboxEnabled()
			? (await import("$lib/server/sandbox/auth")).sandboxAuth(event.cookies)
			: createServerClient(publicEnv.PUBLIC_SUPABASE_URL!, publicEnv.PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
					cookies: {
						getAll: () => event.cookies.getAll(),
						setAll: (cookiesToSet) => {
							cookiesToSet.forEach(({ name, value, options }) => event.cookies.set(name, value, { ...options, path: "/" }));
						}
					}
				});

		// getClaims() verifies the JWT, unlike getSession() which trusts the cookie.
		event.locals.getAdmin = async () => {
			const { data, error } = await event.locals.supabase.auth.getClaims();
			const email = typeof data?.claims?.email === "string" ? data.claims.email.toLowerCase() : null;
			if (error || !email || !adminEmails().includes(email)) return null;
			return { email };
		};

		const isLoginRoute = event.url.pathname === "/admin/login";
		const admin = await event.locals.getAdmin();
		event.locals.admin = admin;

		if (!admin && !isLoginRoute) {
			redirect(303, `/admin/login?redirectTo=${encodeURIComponent(event.url.pathname + event.url.search)}`);
		}
		if (admin && isLoginRoute) {
			redirect(303, "/admin");
		}
	}

	const response = await resolve(event, {
		filterSerializedResponseHeaders: (name) => name === "content-range" || name === "x-supabase-api-version"
	});

	// Signing pages (/sign/<token>) show a customer's booking, so like the admin they're never cached or indexed, and the
	// token in the URL isn't leaked to other sites through the Referer header.
	const isSigningRoute = event.url.pathname.startsWith("/sign/");
	if (isAdminRoute || isSigningRoute || sandboxEnabled()) {
		response.headers.set("X-Robots-Tag", "noindex, nofollow");
		response.headers.set("Cache-Control", "private, no-store");
	}
	if (isSigningRoute) response.headers.set("Referrer-Policy", "no-referrer");

	return response;
};

// Runs only for unexpected errors (bugs, outages) and unmatched URLs; errors thrown with error(status, message) skip it and
// keep their own message. Unexpected ones are logged with a short reference that the error page shows, so a customer can
// quote it and it can be found in the Netlify function logs; their details never reach the browser.
export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (status < 500) return { message };

	const errorId = crypto.randomUUID().slice(0, 8);
	console.error(`[${errorId}] ${event.request.method} ${event.url.pathname} failed:`, error);
	return { message: "Internal Error", errorId };
};
