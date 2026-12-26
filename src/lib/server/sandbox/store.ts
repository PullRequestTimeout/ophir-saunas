// Where the sandbox keeps its data between requests: Netlify Blobs on Netlify, or a file (.sandbox/data.json) locally.

import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { getStore } from "@netlify/blobs";

export interface SandboxStore {
	/** The saved snapshot, "unchanged" if it's still `known`, or null if nothing is saved */
	load(known: string | undefined): Promise<{ data: string; version: string } | "unchanged" | null>;
	/** Saves over version `replaces` (or creates it) and returns the new version; undefined if someone else saved first */
	save(data: string, replaces: string | undefined): Promise<string | undefined>;
	clear(): Promise<void>;
}

const KEY = "data";

function blobStore(): SandboxStore {
	// Netlify gives each request its own access token, so the store is opened per call. Strong consistency means a page
	// loaded right after a save sees it, even from another server instance.
	const blobs = () => getStore({ name: "sandbox", consistency: "strong" });
	return {
		async load(known) {
			const saved = await blobs().getWithMetadata(KEY, { type: "text", etag: known });
			if (!saved) return null;
			if (known && saved.etag === known) return "unchanged";
			if (!saved.etag) throw new Error("Netlify Blobs returned no etag");
			return { data: saved.data, version: saved.etag };
		},
		async save(data, replaces) {
			const result = await blobs().set(KEY, data, replaces ? { onlyIfMatch: replaces } : { onlyIfNew: true });
			return result.modified ? result.etag : undefined;
		},
		async clear() {
			await blobs().delete(KEY);
		}
	};
}

function fileStore(): SandboxStore {
	const dir = ".sandbox";
	const file = `${dir}/${KEY}.json`;
	const hash = (data: string) => createHash("sha1").update(data).digest("hex");
	return {
		async load(known) {
			const data = await readFile(file, "utf8").catch(() => null);
			if (data === null) return null;
			const version = hash(data);
			return version === known ? "unchanged" : { data, version };
		},
		// Only one dev server uses the file, so there's nobody to race with
		async save(data) {
			await mkdir(dir, { recursive: true });
			await writeFile(file, data);
			return hash(data);
		},
		async clear() {
			await rm(file, { force: true });
		}
	};
}

// SITE_ID is always set inside Netlify functions
export const openStore = () => (process.env.SITE_ID ? blobStore() : fileStore());
