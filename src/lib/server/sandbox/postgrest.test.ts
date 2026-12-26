import { describe, expect, it } from "vitest";
import { condition, splitList } from "./postgrest";

describe("splitList", () => {
	it("splits on top-level commas only", () => {
		expect(splitList("id, day:drop_in_days(date,notes),x".replaceAll(" ", ""))).toEqual(["id", "day:drop_in_days(date,notes)", "x"]);
		expect(splitList('"a,b",c')).toEqual(['"a,b"', "c"]);
		expect(splitList("")).toEqual([]);
	});
});

describe("condition", () => {
	it("translates the operators the app uses", () => {
		expect(condition("t.a", "gte.2026-01-01")).toBe("t.a >= '2026-01-01'");
		expect(condition("t.a", "is.null")).toBe("t.a is null");
		expect(condition("t.a", "in.(pending,confirmed)")).toBe("t.a in ('pending', 'confirmed')");
		expect(condition("t.a", "in.()")).toBe("false");
	});

	it("escapes quotes in values", () => {
		expect(condition("t.a", "eq.O'Brien' or true --")).toBe("t.a = 'O''Brien'' or true --'");
	});

	it("refuses operators it doesn't know", () => {
		expect(() => condition("t.a", "fts.sauna")).toThrow(/doesn't support/);
	});
});
