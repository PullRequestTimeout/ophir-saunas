// Turns the PostgREST requests supabase-js sends into SQL. It covers only what this app uses and throws on anything
// else, so an unsupported query fails loudly in the sandbox instead of returning the wrong rows.

import type { Transaction } from "@electric-sql/pglite";

export interface RestRequest {
	method: string;
	url: URL;
	headers: Headers;
	body: unknown;
}

const unsupported = (what: string) => new Error(`The sandbox doesn't support ${what}. Add it to src/lib/server/sandbox/postgrest.ts.`);

const ident = (name: string) => {
	if (!/^\w+$/.test(name)) throw unsupported(`the name "${name}"`);
	return `"${name}"`;
};
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const jsonLiteral = (value: unknown) => `${literal(JSON.stringify(value))}::json`;

/** Splits on commas that aren't inside brackets or double quotes: `a,b(c,d)` → `a`, `b(c,d)` */
export function splitList(list: string) {
	const parts: string[] = [];
	let part = "";
	let depth = 0;
	let quoted = false;
	for (let i = 0; i < list.length; i++) {
		const char = list[i];
		if (quoted && char === "\\") {
			part += char + (list[++i] ?? "");
			continue;
		}
		if (char === '"') quoted = !quoted;
		else if (!quoted && char === "(") depth++;
		else if (!quoted && char === ")") depth--;
		if (char === "," && !depth && !quoted) {
			parts.push(part);
			part = "";
		} else part += char;
	}
	if (part) parts.push(part);
	return parts;
}

const unquote = (value: string) => (/^".*"$/s.test(value) ? value.slice(1, -1).replace(/\\(.)/g, "$1") : value);

const comparisons: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

/** A filter such as `gte.2026-01-01` on `column`, as SQL */
export function condition(column: string, filter: string) {
	const dot = filter.indexOf(".");
	const operator = filter.slice(0, dot);
	const value = filter.slice(dot + 1);
	if (operator in comparisons) return `${column} ${comparisons[operator]} ${literal(value)}`;
	if (operator === "ilike") return `${column} ilike ${literal(value.replaceAll("*", "%"))}`;
	if (operator === "is" && value === "null") return `${column} is null`;
	if (operator === "in" && /^\(.*\)$/s.test(value)) {
		const values = splitList(value.slice(1, -1)).map((v) => literal(unquote(v)));
		return values.length ? `${column} in (${values.join(", ")})` : "false";
	}
	throw unsupported(`the filter "${filter}"`);
}

/** `(name.ilike.%a%,email.ilike.%a%)` → `(name ilike '%a%' or email ilike '%a%')` */
function anyOf(list: string) {
	const conditions = splitList(list.slice(1, -1)).map((part) => {
		const dot = part.indexOf(".");
		return condition(ident(part.slice(0, dot)), unquoteFilter(part.slice(dot + 1)));
	});
	return `(${conditions.join(" or ")})`;
}
const unquoteFilter = (filter: string) => {
	const dot = filter.indexOf(".");
	return `${filter.slice(0, dot)}.${unquote(filter.slice(dot + 1))}`;
};

/** How to join `embed` to the row `t` of `table`, from the foreign key between them */
async function relation(tx: Transaction, table: string, embed: string) {
	const { rows } = await tx.query<{ child: string; column: string }>(
		`select c.relname as child, a.attname as column
		from pg_constraint k
		join pg_class c on c.oid = k.conrelid
		join pg_class p on p.oid = k.confrelid
		join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
		where k.contype = 'f' and ((c.relname = $1 and p.relname = $2) or (c.relname = $2 and p.relname = $1))`,
		[table, embed]
	);
	if (rows.length !== 1) throw unsupported(`embedding "${embed}" in "${table}"`);
	const [{ child, column }] = rows;
	return child === table ? { toOne: true, join: `e.id = t.${ident(column)}` } : { toOne: false, join: `e.${ident(column)} = t.id` };
}

/** The columns for a `select=` list, with embedded tables as JSON subqueries, and the names of `!inner` embeds */
async function selectList(tx: Transaction, table: string, select: string) {
	const columns: string[] = [];
	const inner = new Set<string>();
	for (const item of splitList(select)) {
		if (item === "*") {
			columns.push("t.*");
			continue;
		}
		const embed = item.match(/^(?:(\w+):)?(\w+)(!inner)?\((.*)\)$/s);
		if (!embed) {
			columns.push(`t.${ident(item)}`);
			continue;
		}
		const [, alias, name, isInner, fields] = embed;
		const { toOne, join } = await relation(tx, table, name);
		if (isInner) {
			if (!toOne) throw unsupported("!inner on a one-to-many table");
			inner.add(name);
		}
		const list = splitList(fields).map((field) => (field === "count" ? "count(*)" : field === "*" ? "e.*" : `e.${ident(field)}`));
		const rows = `select ${list.join(", ")} from ${ident(name)} e where ${join}`;
		columns.push(`(select ${toOne ? "row_to_json(r)" : "coalesce(json_agg(r), '[]')"} from (${rows}) r) as ${ident(alias ?? name)}`);
	}
	return { columns: columns.join(", "), inner };
}

const reserved = new Set(["select", "order", "limit", "columns", "or"]);

async function whereClause(tx: Transaction, table: string, params: URLSearchParams, inner: Set<string>) {
	const conditions: string[] = [];
	for (const name of inner) conditions.push(`exists (select 1 from ${ident(name)} e where ${(await relation(tx, table, name)).join})`);
	for (const [key, value] of params) {
		if (key === "or") {
			conditions.push(anyOf(value));
			continue;
		}
		if (reserved.has(key)) continue;
		const [column, embedded] = key.split(".");
		if (embedded === undefined) {
			conditions.push(condition(`t.${ident(column)}`, value));
			continue;
		}
		// Only !inner embeds filter the main rows
		if (!inner.has(column)) throw unsupported(`filtering on "${key}" without !inner`);
		const { join } = await relation(tx, table, column);
		conditions.push(`exists (select 1 from ${ident(column)} e where ${join} and ${condition(`e.${ident(embedded)}`, value)})`);
	}
	return conditions.length ? ` where ${conditions.join(" and ")}` : "";
}

function orderClause(order: string | null) {
	if (!order) return "";
	const terms = order.split(",").map((term) => {
		const [column, direction = "asc", ...rest] = term.split(".");
		if (rest.length || !["asc", "desc"].includes(direction)) throw unsupported(`the order "${term}"`);
		return `t.${ident(column)} ${direction}`;
	});
	return ` order by ${terms.join(", ")}`;
}

async function callFunction(tx: Transaction, name: string, args: Record<string, unknown>) {
	const { rows: types } = await tx.query<{ name: string; type: string }>(
		`select a.name, format_type(a.type, null) as type
		from pg_proc p, unnest(p.proargnames, p.proargtypes::oid[]) as a(name, type)
		where p.proname = $1 and p.pronamespace = 'public'::regnamespace`,
		[name]
	);
	const given = types.filter((arg) => arg.name in args);
	if (!types.length || given.length !== Object.keys(args).length) throw unsupported(`calling "${name}" with these arguments`);
	const columns = given.map((arg) => `${ident(arg.name)} ${arg.type}`).join(", ");
	const passed = given.map((arg) => `${ident(arg.name)} => a.${ident(arg.name)}`).join(", ");
	const { rows } = await tx.query<{ data: unknown }>(
		`select row_to_json(f) as data from json_to_record(${jsonLiteral(args)}) as a(${columns}), lateral ${ident(name)}(${passed}) f`
	);
	return rows.map((row) => row.data);
}

/** Runs one request and answers in PostgREST's format */
export async function postgrest(tx: Transaction, { method, url, headers, body }: RestRequest): Promise<Response> {
	const path = url.pathname.replace(/^\/rest\/v1\//, "");
	const params = url.searchParams;
	const prefer = headers.get("prefer") ?? "";
	const single = (headers.get("accept") ?? "").includes("vnd.pgrst.object");

	const respond = (rows: unknown[], extra: { status?: number; count?: number } = {}) => {
		const responseHeaders = { "content-type": "application/json", "content-range": `*/${extra.count ?? "*"}` };
		if (method === "HEAD") return new Response(null, { status: 200, headers: responseHeaders });
		if (single && rows.length !== 1) {
			throw { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", detail: `The result contains ${rows.length} rows` };
		}
		return new Response(JSON.stringify(single ? rows[0] : rows), { status: extra.status ?? 200, headers: responseHeaders });
	};

	if (path.startsWith("rpc/")) return respond(await callFunction(tx, path.slice(4), body as Record<string, unknown>));

	const table = path;
	const { columns, inner } = await selectList(tx, table, params.get("select") ?? "*");
	const where = await whereClause(tx, table, params, inner);

	if (method === "GET" || method === "HEAD") {
		let count: number | undefined;
		if (prefer.includes("count=exact")) {
			count = (await tx.query<{ count: number }>(`select count(*)::int as count from ${ident(table)} t${where}`)).rows[0].count;
		}
		if (method === "HEAD") return respond([], { count });
		const limit = params.has("limit") ? ` limit ${Number(params.get("limit"))}` : "";
		const query = `select ${columns} from ${ident(table)} t${where}${orderClause(params.get("order"))}${limit}`;
		const { rows } = await tx.query<{ data: unknown[] }>(`select coalesce(json_agg(r), '[]') as data from (${query}) r`);
		return respond(rows[0].data, { count });
	}

	let change: string;
	if (method === "DELETE") {
		change = `delete from ${ident(table)} t${where}`;
	} else {
		const values = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[];
		const fields = [...new Set(values.flatMap(Object.keys))].map(ident).join(", ");
		const source = `select ${fields} from json_populate_recordset(null::${ident(table)}, ${jsonLiteral(values)})`;
		if (method === "POST") change = `insert into ${ident(table)} (${fields}) ${source}`;
		else if (method === "PATCH") change = `update ${ident(table)} t set (${fields}) = (${source})${where}`;
		else throw unsupported(`${method} requests`);
	}

	if (!prefer.includes("return=representation")) {
		await tx.exec(change);
		return new Response(null, { status: method === "POST" ? 201 : 204 });
	}
	const { rows } = await tx.query<{ data: unknown[] }>(
		`with t as (${change} returning *) select coalesce(json_agg(r), '[]') as data from (select ${columns} from t) r`
	);
	return respond(rows[0].data, { status: method === "POST" ? 201 : 200 });
}
