// The sandbox: a stand-in for Supabase, so the dev site and local development need no database project. It's on when
// SANDBOX=true and is only ever loaded then (see $lib/server/supabase.ts).
//
// PGlite (Postgres compiled to WebAssembly) runs the real migrations in memory, so bookings go through the same SQL
// functions as production. supabase-js talks to it through sandboxFetch, which answers the PostgREST requests the app
// makes. After each write the data is saved as one JSON snapshot (see store.ts), which is what other server instances
// and later visits load.

import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { postgrest, type RestRequest } from "./postgrest";
import seed from "./seed.sql?raw";
import { openStore } from "./store";

const migrations = import.meta.glob<string>("/supabase/migrations/*.sql", { query: "?raw", import: "default", eager: true });

/** A write that keeps losing to other instances' writes gives up after this many tries */
const MAX_ATTEMPTS = 5;

const store = openStore();
/** The version of the snapshot in memory; undefined until one is loaded or saved */
let version: string | undefined;

async function start() {
	const pg = await PGlite.create({ extensions: { pgcrypto } });
	// Roles that a Supabase project comes with
	await pg.exec("create role anon; create role authenticated; create role service_role bypassrls;");
	for (const path of Object.keys(migrations).sort()) await pg.exec(migrations[path]);
	return pg;
}

let database: ReturnType<typeof start> | undefined;
const connect = () => (database ??= start());

const tableNames = async (tx: Transaction) =>
	(await tx.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public' order by 1")).rows.map((t) => t.name);

async function dump() {
	const pg = await connect();
	return pg.transaction(async (tx) => {
		const data: Record<string, unknown> = {};
		for (const table of await tableNames(tx)) {
			const { rows } = await tx.query<{ data: unknown }>(`select coalesce(json_agg(t), '[]') as data from "${table}" t`);
			data[table] = rows[0].data;
		}
		return JSON.stringify(data);
	});
}

async function restore(snapshot: string) {
	const data = JSON.parse(snapshot) as Record<string, unknown[]>;
	const pg = await connect();
	await pg.transaction(async (tx) => {
		// Skips foreign key checks, so tables can load in any order
		await tx.exec("set local session_replication_role = replica");
		for (const table of await tableNames(tx)) {
			await tx.exec(`truncate "${table}" cascade`);
		}
		for (const table of await tableNames(tx)) {
			await tx.query(`insert into "${table}" select * from json_populate_recordset(null::"${table}", $1::text::json)`, [
				JSON.stringify(data[table] ?? [])
			]);
		}
		if (!(await tx.query("select 1 from settings")).rows.length) throw new Error("The snapshot has no settings row");
	});
}

/** Loads the sample data over whatever is in memory */
async function loadSeed() {
	// A fresh database, so the migrations' own rows (prices and settings) come back too
	const previous = database;
	database = start();
	await (await connect()).exec(seed);
	await (await previous)?.close();
}

/** Brings memory up to date with the saved snapshot, creating it from the sample data the first time */
async function pull() {
	const saved = await store.load(version);
	if (saved === "unchanged") return;
	if (saved) {
		try {
			await restore(saved.data);
			version = saved.version;
			return;
		} catch (err) {
			// Usually a snapshot from before a migration that it no longer fits
			console.warn("[sandbox] The saved data doesn't fit the current schema, so it was replaced with the sample data", err);
		}
	}
	await loadSeed();
	version = await store.save(await dump(), saved?.version);
	// Another instance got there first, so use its data
	if (!version) await pull();
}

// One request at a time: a pull replaces every row, so nothing may read or write halfway through it.
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(task: () => Promise<T>): Promise<T> {
	const result = queue.then(task);
	queue = result.catch(() => {});
	return result;
}

async function run(request: RestRequest) {
	const pg = await connect();
	return pg.transaction(async (tx) => {
		// The app's role, so a missing grant fails here as it would in Supabase
		await tx.exec("set local role service_role; set local search_path = public");
		return postgrest(tx, request);
	});
}

const errorResponse = (err: unknown) => {
	const { code = "XX000", message = String(err), detail = null, hint = null } = (err ?? {}) as Record<string, string | null | undefined>;
	return Response.json({ code, message, details: detail, hint }, { status: code === "PGRST116" ? 406 : 400 });
};

/** Answers supabase-js's requests from the sandbox database */
export async function sandboxFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const request = new Request(input, init);
	const body = await request.text();
	const rest: RestRequest = { method: request.method, url: new URL(request.url), headers: request.headers, body: body ? JSON.parse(body) : null };
	const writes = request.method !== "GET" && request.method !== "HEAD";

	return exclusive(async () => {
		for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
			await pull();
			let response: Response;
			try {
				response = await run(rest);
			} catch (err) {
				return errorResponse(err);
			}
			if (!writes) return response;

			const saved = await store.save(await dump(), version);
			// Whether or not it saved, memory no longer matches the old version
			version = saved;
			if (saved) return response;
			// Another instance saved in between: load its data and run this write again on top
		}
		return errorResponse({ code: "40001", message: "The sandbox is busy. Please try again." });
	});
}

/** Throws away everything people have added and starts again from the sample data */
export async function resetSandbox() {
	await exclusive(async () => {
		await store.clear();
		version = undefined;
		await pull();
	});
}
