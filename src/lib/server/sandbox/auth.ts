// Admin sign-in for the sandbox: any address in ADMIN_EMAILS with the shared SANDBOX_PASSWORD. It provides the few
// supabase.auth methods the admin uses, and keeps the session in a signed cookie.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Cookies } from "@sveltejs/kit";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "$env/dynamic/private";

const COOKIE = "sandbox_admin";

/** Keyed by the password, so changing it signs everyone out */
const sign = (value: string) => createHmac("sha256", env.SANDBOX_PASSWORD!).update(value).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));

export function sandboxAuth(cookies: Cookies): SupabaseClient {
	const auth = {
		async getClaims() {
			const [email, signature] = (cookies.get(COOKIE) ?? "").split("|");
			if (!env.SANDBOX_PASSWORD || !email || !signature || !same(signature, sign(email))) return { data: null, error: null };
			return { data: { claims: { email } }, error: null };
		},
		async signInWithPassword({ email, password }: { email: string; password: string }) {
			if (!env.SANDBOX_PASSWORD) console.warn("[sandbox] Set SANDBOX_PASSWORD to sign in to the admin.");
			if (!env.SANDBOX_PASSWORD || !same(password, env.SANDBOX_PASSWORD)) return { error: new Error("Wrong password") };
			cookies.set(COOKIE, `${email}|${sign(email)}`, { path: "/", maxAge: 60 * 60 * 24 * 30 });
			return { error: null };
		},
		async signOut() {
			cookies.delete(COOKIE, { path: "/" });
			return { error: null };
		}
	};
	return { auth } as unknown as SupabaseClient;
}
