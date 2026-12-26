import { env } from "$env/dynamic/private";

/** Whether this site runs on the sandbox database instead of Supabase. Never set SANDBOX on the live site. */
export const sandboxEnabled = () => env.SANDBOX === "true";
